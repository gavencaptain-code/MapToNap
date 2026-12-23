window.LandNap = window.LandNap || {};

(function (NS) {
  // ============================================================================
  // CORE GIS ENGINE · TERRARIUM DEM, TERRAIN, SPATIAL ANALYSIS & SHP/CSV/DXF IO
  // Exact Local Meter Coordinates: +X = East, +Y = South (DXF outputs -Y North)
  // ============================================================================

  const demCache = new Map();

  function lng2tileF(lng, z) {
    return ((lng + 180) / 360) * Math.pow(2, z);
  }
  function lat2tileF(lat, z) {
    const c = Math.max(-85, Math.min(85, lat));
    const r = (c * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
  }

  function loadCorsTile(url, timeoutMs = 5500) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      let done = false;
      const tm = setTimeout(() => {
        if (!done) { done = true; reject(new Error("Tile timeout")); }
      }, timeoutMs);
      img.onload = () => {
        if (!done) { done = true; clearTimeout(tm); resolve(img); }
      };
      img.onerror = () => {
        if (!done) { done = true; clearTimeout(tm); reject(new Error("Tile error")); }
      };
      img.src = url;
    });
  }

  function pointInRing(x, y, ring) {
    if (!ring || ring.length < 3) return false;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function distToSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-8) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function distToPolyline(px, py, pts) {
    if (!pts || pts.length < 2) return Infinity;
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSeg(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < best) best = d;
    }
    return best;
  }

  function polyBBox(ring) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of ring) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    return { minX, maxX, minY, maxY };
  }

  function buildWaterCalibratedFallbackDem(scene, gridN) {
    const N = gridN;
    const R = (scene && scene.meta && scene.meta.radius) || 600;
    const cellM = (R * 2) / (N - 1);
    const grid = new Float32Array(N * N);

    const waterPolys = (scene && scene.waterPolys ? scene.waterPolys : []).map(w => ({
      outer: w.outer,
      bb: polyBBox(w.outer || [])
    }));
    const waterways = (scene && scene.waterways ? scene.waterways : []).filter(w => w.pts && w.pts.length >= 2);
    const parks = (scene && scene.parks ? scene.parks : []).filter(p => p.outer && p.outer.length >= 3);

    let seed = Math.abs(Math.round(((scene.meta.lat || 0) * 1000 + (scene.meta.lng || 0) * 1000)));
    const ph1 = (seed % 628) / 100;
    const ph2 = ((seed * 7) % 628) / 100;

    let minZ = Infinity, maxZ = -Infinity, sumZ = 0;
    for (let r = 0; r < N; r++) {
      const my = -R + r * cellM;
      for (let c = 0; c < N; c++) {
        const mx = -R + c * cellM;
        let dWat = R * 1.4;
        for (const wp of waterPolys) {
          if (mx >= wp.bb.minX && mx <= wp.bb.maxX && my >= wp.bb.minY && my <= wp.bb.maxY && pointInRing(mx, my, wp.outer)) {
            dWat = 0;
            break;
          }
          dWat = Math.min(dWat, distToPolyline(mx, my, wp.outer));
        }
        for (const ww of waterways) dWat = Math.min(dWat, distToPolyline(mx, my, ww.pts));

        let parkBoost = 0;
        for (const pk of parks) {
          if (pointInRing(mx, my, pk.outer)) { parkBoost = 4.5; break; }
        }

        const nx = mx / R, ny = my / R;
        const undul = 3.2 * Math.sin(nx * 2.4 + ph1) + 2.4 * Math.cos(ny * 2.1 + ph2) + 1.4 * Math.sin((nx - ny) * 3.1);
        const bankRise = Math.min(18, Math.pow(dWat / 120, 0.78) * 6.5);
        const elev = Math.max(0.5, 2.0 + bankRise + parkBoost + undul * (dWat < 8 ? 0.08 : 0.65));
        grid[r * N + c] = elev;
        if (elev < minZ) minZ = elev;
        if (elev > maxZ) maxZ = elev;
        sumZ += elev;
      }
    }

    return {
      grid,
      N,
      radiusM: R,
      cellM,
      minZ,
      maxZ,
      meanZ: sumZ / (N * N),
      reliefM: maxZ - minZ,
      source: "本地模拟高程"
    };
  }

  /**
   * 1. Real AWS Open Data Terrarium DEM Grid Sampler (+ smooth 3x3 micro-noise cleanup)
   */
  async function fetchDemGrid(scene, gridN = 128) {
    const R = (scene && scene.meta && scene.meta.radius) || 600;
    const lat = (scene && scene.meta && scene.meta.lat) || 48.8566;
    const lng = (scene && scene.meta && scene.meta.lng) || 2.3452;
    const key = `${lat.toFixed(5)}_${lng.toFixed(5)}_${R}_${gridN}`;
    if (demCache.has(key)) return demCache.get(key);

    const proj = (scene && scene.proj) || NS.createSiteProjector(lng, lat);
    const z = R <= 450 ? 14 : 13;

    const [minLng, maxLat] = proj.toLngLat(-R, -R); // NW corner (-X, -Y)
    const [maxLng, minLat] = proj.toLngLat(R, R);   // SE corner (+X, +Y)
    const tx0 = Math.floor(lng2tileF(minLng, z));
    const tx1 = Math.floor(lng2tileF(maxLng, z));
    const ty0 = Math.floor(lat2tileF(maxLat, z));
    const ty1 = Math.floor(lat2tileF(minLat, z));

    const cols = tx1 - tx0 + 1;
    const rows = ty1 - ty0 + 1;
    const tileJobs = [];
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
        tileJobs.push(
          loadCorsTile(url, 5500)
            .then(img => ({ tx, ty, img }))
            .catch(() => null)
        );
      }
    }

    const loaded = (await Promise.all(tileJobs)).filter(Boolean);
    if (!loaded.length) {
      const fb = buildWaterCalibratedFallbackDem(scene, gridN);
      demCache.set(key, fb);
      return fb;
    }

    const stitch = document.createElement("canvas");
    stitch.width = cols * 256;
    stitch.height = rows * 256;
    const sctx = stitch.getContext("2d", { willReadFrequently: true });
    for (const item of loaded) {
      sctx.drawImage(item.img, (item.tx - tx0) * 256, (item.ty - ty0) * 256, 256, 256);
    }

    let imgData;
    try {
      imgData = sctx.getImageData(0, 0, stitch.width, stitch.height).data;
    } catch (_err) {
      const fb = buildWaterCalibratedFallbackDem(scene, gridN);
      demCache.set(key, fb);
      return fb;
    }

    const sampleAtPixel = (px, py) => {
      const cx = Math.max(0, Math.min(stitch.width - 1, px));
      const cy = Math.max(0, Math.min(stitch.height - 1, py));
      const idx = (cy * stitch.width + cx) * 4;
      const a = imgData[idx + 3];
      if (a === 0) return NaN;
      return (imgData[idx] * 256 + imgData[idx + 1] + imgData[idx + 2] / 256) - 32768;
    };

    const rawGrid = new Float32Array(gridN * gridN);
    const cellM = (R * 2) / (gridN - 1);
    let validCount = 0;
    let sumValid = 0;

    for (let r = 0; r < gridN; r++) {
      const my = -R + r * cellM;
      for (let c = 0; c < gridN; c++) {
        const mx = -R + c * cellM;
        const [pLng, pLat] = proj.toLngLat(mx, my);
        const fx = (lng2tileF(pLng, z) - tx0) * 256;
        const fy = (lat2tileF(pLat, z) - ty0) * 256;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const x1 = x0 + 1, y1 = y0 + 1;
        const ux = fx - x0, uy = fy - y0;

        const v00 = sampleAtPixel(x0, y0);
        const v10 = sampleAtPixel(x1, y0);
        const v01 = sampleAtPixel(x0, y1);
        const v11 = sampleAtPixel(x1, y1);

        let val;
        if (Number.isFinite(v00) && Number.isFinite(v10) && Number.isFinite(v01) && Number.isFinite(v11)) {
          const top = v00 * (1 - ux) + v10 * ux;
          const bot = v01 * (1 - ux) + v11 * ux;
          val = top * (1 - uy) + bot * uy;
        } else {
          const arr = [v00, v10, v01, v11].filter(Number.isFinite);
          val = arr.length ? arr[0] : NaN;
        }
        rawGrid[r * gridN + c] = val;
        if (Number.isFinite(val)) { validCount++; sumValid += val; }
      }
    }

    if (validCount < gridN * gridN * 0.4) {
      const fb = buildWaterCalibratedFallbackDem(scene, gridN);
      demCache.set(key, fb);
      return fb;
    }

    const fillAvg = sumValid / validCount;
    for (let i = 0; i < rawGrid.length; i++) {
      if (!Number.isFinite(rawGrid[i])) rawGrid[i] = fillAvg;
    }

    // Light 3x3 smoothing (0.32 weight) to remove Terrarium integer stepping artifacts while keeping terrain crisp
    const grid = new Float32Array(gridN * gridN);
    let minZ = Infinity, maxZ = -Infinity, sumZ = 0;
    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        let acc = 0, w = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = Math.max(0, Math.min(gridN - 1, r + dr));
            const cc = Math.max(0, Math.min(gridN - 1, c + dc));
            const wt = (dr === 0 && dc === 0) ? 4 : 1;
            acc += rawGrid[rr * gridN + cc] * wt;
            w += wt;
          }
        }
        const center = rawGrid[r * gridN + c];
        const v = center * 0.68 + (acc / w) * 0.32;
        grid[r * gridN + c] = v;
        if (v < minZ) minZ = v;
        if (v > maxZ) maxZ = v;
        sumZ += v;
      }
    }

    const res = {
      grid,
      N: gridN,
      radiusM: R,
      cellM,
      minZ,
      maxZ,
      meanZ: sumZ / (gridN * gridN),
      reliefM: maxZ - minZ,
      source: `AWS Terrarium DEM (z${z})`
    };
    demCache.set(key, res);
    return res;
  }

  /**
   * 2. Horn 3x3 Terrain Derivatives (Slope Deg, Aspect Deg, Hillshade)
   */
  function computeTerrainDerivatives(dem, sunAzDeg = 315, sunAltDeg = 45) {
    const N = dem.N;
    const g = dem.grid;
    const d = dem.cellM;
    const slopeDeg = new Float32Array(N * N);
    const aspectDeg = new Float32Array(N * N);
    const hillshade = new Float32Array(N * N);

    const sunAltRad = (sunAltDeg * Math.PI) / 180;
    const zenRad = Math.PI / 2 - sunAltRad;
    // Aspect convention: 0=North (+Y in geographic = -r in our top-down grid!), 90=East (+c), 180=South (+r), 270=West (-c)
    const sunAzRad = (sunAzDeg * Math.PI) / 180;

    const slopeBins = [0, 0, 0, 0, 0]; // <3, 3-8, 8-15, 15-25, >25
    const aspectBins = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // N, NE, E, SE, S, SW, W, NW, Flat

    for (let r = 0; r < N; r++) {
      const rm = Math.max(0, r - 1), rp = Math.min(N - 1, r + 1);
      for (let c = 0; c < N; c++) {
        const cm = Math.max(0, c - 1), cp = Math.min(N - 1, c + 1);
        const a = g[rm * N + cm], b = g[rm * N + c], cV = g[rm * N + cp];
        const dV = g[r * N + cm], f = g[r * N + cp];
        const gV = g[rp * N + cm], h = g[rp * N + c], iV = g[rp * N + cp];

        // Horn slopes: +X East (c), +Y South (r), so dz/dy_north = -dz/dr
        const dzdx = ((cV + 2 * f + iV) - (a + 2 * dV + gV)) / (8 * d);
        const dzdySouth = ((gV + 2 * h + iV) - (a + 2 * b + cV)) / (8 * d);
        const dzdyNorth = -dzdySouth;

        const rise = Math.hypot(dzdx, dzdyNorth);
        const slRad = Math.atan(rise);
        const slDeg = (slRad * 180) / Math.PI;
        slopeDeg[r * N + c] = slDeg;

        // Downslope direction in geographic azimuth (clockwise from North)
        let asp = -1;
        if (slDeg >= 0.45) {
          const downE = -dzdx;
          const downN = -dzdyNorth;
          asp = ((Math.atan2(downE, downN) * 180) / Math.PI + 360) % 360;
        }
        aspectDeg[r * N + c] = asp;

        // Lambertian Hillshade
        const aspRad = asp >= 0 ? (asp * Math.PI) / 180 : 0;
        const hs = Math.cos(zenRad) * Math.cos(slRad) + Math.sin(zenRad) * Math.sin(slRad) * Math.cos(sunAzRad - aspRad);
        hillshade[r * N + c] = Math.max(0, Math.min(1, hs));

        // Classify inside circle for accurate site metrics
        const mx = -dem.radiusM + c * d;
        const my = -dem.radiusM + r * d;
        if (Math.hypot(mx, my) <= dem.radiusM) {
          if (slDeg < 3) slopeBins[0]++;
          else if (slDeg < 8) slopeBins[1]++;
          else if (slDeg < 15) slopeBins[2]++;
          else if (slDeg < 25) slopeBins[3]++;
          else slopeBins[4]++;

          if (asp < 0) aspectBins[8]++;
          else {
            const oct = Math.floor(((asp + 22.5) % 360) / 45);
            aspectBins[oct]++;
          }
        }
      }
    }

    const totalIn = Math.max(1, slopeBins.reduce((s, v) => s + v, 0));
    const slopeStats = [
      { label: "平缓 0–3°", pct: Math.round((slopeBins[0] / totalIn) * 100), col: "#22c55e" },
      { label: "缓坡 3–8°", pct: Math.round((slopeBins[1] / totalIn) * 100), col: "#84cc16" },
      { label: "中坡 8–15°", pct: Math.round((slopeBins[2] / totalIn) * 100), col: "#eab308" },
      { label: "陡坡 15–25°", pct: Math.round((slopeBins[3] / totalIn) * 100), col: "#f97316" },
      { label: "急坡 >25°", pct: Math.round((slopeBins[4] / totalIn) * 100), col: "#ef4444" }
    ];
    const aspNames = ["北 N", "东北 NE", "东 E", "东南 SE", "南 S", "西南 SW", "西 W", "西北 NW", "平地"];
    const aspCols = ["#38bdf8", "#60a5fa", "#818cf8", "#f59e0b", "#ef4444", "#fb923c", "#facc15", "#2dd4bf", "#94a3b8"];
    const aspectStats = aspNames.map((label, idx) => ({
      label,
      pct: Math.round((aspectBins[idx] / totalIn) * 100),
      col: aspCols[idx]
    }));

    return { slopeDeg, aspectDeg, hillshade, slopeStats, aspectStats };
  }

  /**
   * 3. Marching Squares Contour Extraction in local meters [x, y]
   */
  function extractContours(dem, intervalM = 2) {
    const step = Math.max(0.5, intervalM);
    const N = dem.N, g = dem.grid, R = dem.radiusM, d = dem.cellM;
    const startElev = Math.ceil(dem.minZ / step) * step;
    const endElev = Math.floor(dem.maxZ / step) * step;
    const levels = [];

    for (let elev = startElev; elev <= endElev + 1e-6; elev += step) {
      const segs = [];
      let labelPt = null;
      const majorRatio = Math.abs(Math.round(elev / (step * 5)) * (step * 5) - elev);
      const isMajor = majorRatio < 1e-3;

      for (let r = 0; r < N - 1; r++) {
        const y0 = -R + r * d, y1 = y0 + d;
        for (let c = 0; c < N - 1; c++) {
          const x0 = -R + c * d, x1 = x0 + d;
          const v0 = g[r * N + c];
          const v1 = g[r * N + c + 1];
          const v2 = g[(r + 1) * N + c + 1];
          const v3 = g[(r + 1) * N + c];

          const mask = (v0 >= elev ? 8 : 0) | (v1 >= elev ? 4 : 0) | (v2 >= elev ? 2 : 0) | (v3 >= elev ? 1 : 0);
          if (mask === 0 || mask === 15) continue;

          const interp = (ax, ay, av, bx, by, bv) => {
            const diff = bv - av;
            const t = Math.abs(diff) < 1e-6 ? 0.5 : (elev - av) / diff;
            return [ax + t * (bx - ax), ay + t * (by - ay)];
          };
          const top = () => interp(x0, y0, v0, x1, y0, v1);
          const right = () => interp(x1, y0, v1, x1, y1, v2);
          const bottom = () => interp(x3x(), y1, v3, x1, y1, v2);
          function x3x() { return x0; }
          const left = () => interp(x0, y0, v0, x0, y1, v3);

          const add = (pA, pB) => {
            segs.push([pA, pB]);
            if (!labelPt && isMajor) {
              const mx = (pA[0] + pB[0]) * 0.5, my = (pA[1] + pB[1]) * 0.5;
              if (Math.hypot(mx, my) < R * 0.78) labelPt = [mx, my];
            }
          };

          switch (mask) {
            case 1: case 14: add(left(), bottom()); break;
            case 2: case 13: add(bottom(), right()); break;
            case 3: case 12: add(left(), right()); break;
            case 4: case 11: add(top(), right()); break;
            case 6: case 9: add(top(), bottom()); break;
            case 7: case 8: add(top(), left()); break;
            case 5: add(top(), left()); add(bottom(), right()); break;
            case 10: add(top(), right()); add(bottom(), left()); break;
          }
        }
      }

      if (segs.length) {
        levels.push({ elev: Number(elev.toFixed(2)), isMajor, segs, labelPt });
      }
      if (levels.length >= 65) break;
    }
    return levels;
  }

  /**
   * 4. Spatial Buffer Distance Field (Water Bodies/Waterways or Road Hierarchy)
   */
  function computeBufferField(scene, target = "water", gridN = 96) {
    const R = (scene && scene.meta && scene.meta.radius) || 600;
    const N = gridN;
    const cellM = (R * 2) / (N - 1);
    const distGrid = new Float32Array(N * N);

    const waterPolys = (scene.waterPolys || []).map(w => ({ outer: w.outer, bb: polyBBox(w.outer || []) }));
    const waterways = (scene.waterways || []).filter(w => w.pts && w.pts.length >= 2);
    const roads = target === "roads_major"
      ? (scene.roads || []).filter(r => r.rank <= 2 || /motorway|trunk|primary|secondary/i.test(r.cls || ""))
      : (scene.roads || []);

    const roadUse = roads.map(r => ({ pts: r.pts, bb: polyBBox(r.pts || []) }));

    for (let r = 0; r < N; r++) {
      const my = -R + r * cellM;
      for (let c = 0; c < N; c++) {
        const mx = -R + c * cellM;
        let minD = R * 2.2;
        if (target === "water") {
          for (const wp of waterPolys) {
            if (mx >= wp.bb.minX && mx <= wp.bb.maxX && my >= wp.bb.minY && my <= wp.bb.maxY && pointInRing(mx, my, wp.outer)) {
              minD = 0;
              break;
            }
            const dEdge = distToPolyline(mx, my, wp.outer);
            if (dEdge < minD) minD = dEdge;
          }
          if (minD > 0) {
            for (const ww of waterways) {
              const dw = distToPolyline(mx, my, ww.pts);
              if (dw < minD) minD = dw;
            }
          }
        } else {
          for (const rd of roadUse) {
            if (mx + minD < rd.bb.minX || mx - minD > rd.bb.maxX || my + minD < rd.bb.minY || my - minD > rd.bb.maxY) continue;
            const dr = distToPolyline(mx, my, rd.pts);
            if (dr < minD) minD = dr;
          }
        }
        distGrid[r * N + c] = minD;
      }
    }
    return { distGrid, N, radiusM: R, cellM };
  }

  function countBuildingsInRings(scene, buf, rings = [30, 60, 120]) {
    const counts = rings.map(() => 0);
    const bldgs = scene.buildings || [];
    const N = buf.N, R = buf.radiusM, d = buf.cellM;
    for (const b of bldgs) {
      if (Math.hypot(b.cx, b.cy) > R) continue;
      const c = Math.max(0, Math.min(N - 1, Math.round((b.cx + R) / d)));
      const r = Math.max(0, Math.min(N - 1, Math.round((b.cy + R) / d)));
      const dist = buf.distGrid[r * N + c];
      for (let i = 0; i < rings.length; i++) {
        if (dist <= rings[i]) { counts[i]++; break; }
      }
    }
    return counts;
  }

  /**
   * 5. Gaussian Kernel Density Estimation (KDE) for POIs + Imported Points
   */
  function computePoiKde(scene, bandwidthM = 120, catFilter = "all", extraPoints = [], gridN = 96) {
    const R = (scene && scene.meta && scene.meta.radius) || 600;
    const pts = [];
    for (const p of (scene.pois || [])) {
      if (Math.hypot(p.x, p.y) > R * 1.15) continue;
      const k = ((p.cat || "") + " " + (p.name || "")).toLowerCase();
      if (catFilter === "food_shop" && !/restaurant|cafe|fast_food|food|shop|supermarket|market|mall|tea|餐|食|商|超|市|茶/.test(k)) continue;
      if (catFilter === "public_svc" && !/hospital|clinic|school|museum|library|bank|park|gov|医|校|院|公|馆|学|园/.test(k)) continue;
      if (catFilter === "transit" && !/transit|bus|subway|station|ferry|stop|站|地铁|公交/.test(k)) continue;
      pts.push([p.x, p.y, 1]);
    }
    for (const ep of extraPoints) pts.push([ep[0], ep[1], ep[2] || 1]);

    const N = gridN, cellM = (R * 2) / (N - 1);
    const grid = new Float32Array(N * N);
    const h = Math.max(40, bandwidthM);
    const h2 = 2 * h * h;
    const cutoffSq = Math.pow(h * 2.8, 2);

    let maxVal = 0, peakIdx = 0;
    for (let r = 0; r < N; r++) {
      const my = -R + r * cellM;
      for (let c = 0; c < N; c++) {
        const mx = -R + c * cellM;
        let acc = 0;
        for (let i = 0; i < pts.length; i++) {
          const dx = mx - pts[i][0], dy = my - pts[i][1];
          const dSq = dx * dx + dy * dy;
          if (dSq < cutoffSq) acc += pts[i][2] * Math.exp(-dSq / h2);
        }
        const idx = r * N + c;
        grid[idx] = acc;
        if (Math.hypot(mx, my) <= R && acc > maxVal) {
          maxVal = acc;
          peakIdx = idx;
        }
      }
    }

    if (maxVal > 0) {
      for (let i = 0; i < grid.length; i++) grid[i] = Math.min(1, grid[i] / maxVal);
    }
    const pr = Math.floor(peakIdx / N), pc = peakIdx % N;
    return {
      grid,
      N,
      radiusM: R,
      cellM,
      count: pts.length,
      maxVal,
      peakCoord: [-R + pc * cellM, -R + pr * cellM]
    };
  }

  /**
   * 6. Facility Service Catchment Voronoi Tessellation
   */
  function computeVoronoiField(scene, mode = "transit", extraPoints = [], gridN = 96) {
    const R = (scene && scene.meta && scene.meta.radius) || 600;
    const rawSeeds = [];
    if (mode === "parks") {
      for (const pk of (scene.parks || [])) {
        if (Math.hypot(pk.cx || 0, pk.cy || 0) <= R) rawSeeds.push({ x: pk.cx, y: pk.cy, name: pk.name || "绿地公园" });
      }
    } else if (mode === "custom" && extraPoints.length) {
      extraPoints.forEach((p, idx) => rawSeeds.push({ x: p[0], y: p[1], name: p[3] || `自定义点 ${idx + 1}` }));
    } else {
      for (const p of (scene.pois || [])) {
        if (Math.hypot(p.x, p.y) > R * 0.98) continue;
        const k = ((p.cat || "") + " " + (p.name || "")).toLowerCase();
        if (mode === "transit" && !/transit|bus|subway|station|stop|站|地铁|公交/.test(k)) continue;
        if (mode === "public" && !/hospital|clinic|school|museum|library|center|医|校|馆|心|社/.test(k)) continue;
        rawSeeds.push({ x: p.x, y: p.y, name: p.name || "服务设施" });
      }
    }

    // Deduplicate dense stops within 55m so Voronoi cells remain legible
    const seeds = [];
    for (const s of rawSeeds) {
      if (!seeds.some(u => Math.hypot(u.x - s.x, u.y - s.y) < 55)) {
        seeds.push(Object.assign({ id: seeds.length, cells: 0, distSum: 0 }, s));
        if (seeds.length >= 20) break;
      }
    }
    if (seeds.length < 3) {
      // Fallback to evenly spaced building anchors if sparse POIs
      const bldgs = (scene.buildings || []).filter(b => Math.hypot(b.cx, b.cy) < R * 0.85);
      const stride = Math.max(1, Math.floor(bldgs.length / 8));
      for (let i = 0; i < bldgs.length && seeds.length < 8; i += stride) {
        const b = bldgs[i];
        if (!seeds.some(u => Math.hypot(u.x - b.cx, u.y - b.cy) < 90)) {
          seeds.push({ id: seeds.length, x: b.cx, y: b.cy, name: b.name || `节点 ${seeds.length + 1}`, cells: 0, distSum: 0 });
        }
      }
    }

    const N = gridN, cellM = (R * 2) / (N - 1);
    const owner = new Int16Array(N * N);
    const distGrid = new Float32Array(N * N);

    for (let r = 0; r < N; r++) {
      const my = -R + r * cellM;
      for (let c = 0; c < N; c++) {
        const mx = -R + c * cellM;
        let bestId = -1, bestD = Infinity;
        for (let s = 0; s < seeds.length; s++) {
          const d = Math.hypot(mx - seeds[s].x, my - seeds[s].y);
          if (d < bestD) { bestD = d; bestId = s; }
        }
        const idx = r * N + c;
        owner[idx] = bestId;
        distGrid[idx] = bestD;
        if (bestId >= 0 && Math.hypot(mx, my) <= R) {
          seeds[bestId].cells++;
          seeds[bestId].distSum += bestD;
        }
      }
    }

    const cellHa = (cellM * cellM) / 10000;
    seeds.forEach(s => {
      s.areaHa = Number((s.cells * cellHa).toFixed(1));
      s.meanDistM = s.cells ? Math.round(s.distSum / s.cells) : 0;
    });

    return { owner, distGrid, seeds, N, radiusM: R, cellM };
  }

  /**
   * 7. Building Height Tiers + 100m Choropleth Grid Density
   */
  function computeBuildingChoropleth(scene, cellSizeM = 100) {
    const R = (scene && scene.meta && scene.meta.radius) || 600;
    const tiers = [
      { id: "t1", label: "低层 1–3F (≤10m)", min: 0, max: 10, col: "#e2e8f0", count: 0, area: 0 },
      { id: "t2", label: "多层 4–6F (10–20m)", min: 10, max: 20, col: "#93c5fd", count: 0, area: 0 },
      { id: "t3", label: "中高层 7–12F (20–40m)", min: 20, max: 40, col: "#3b82f6", count: 0, area: 0 },
      { id: "t4", label: "高层 13–24F (40–80m)", min: 40, max: 80, col: "#f97316", count: 0, area: 0 },
      { id: "t5", label: "超高层 >24F (>80m)", min: 80, max: 9999, col: "#e8413a", count: 0, area: 0 }
    ];

    const gridCols = Math.ceil((R * 2) / cellSizeM);
    const cellArea = cellSizeM * cellSizeM;
    const cells = [];
    for (let r = 0; r < gridCols; r++) {
      for (let c = 0; c < gridCols; c++) {
        cells.push({
          x: -R + c * cellSizeM,
          y: -R + r * cellSizeM,
          size: cellSizeM,
          footprint: 0,
          floorArea: 0,
          count: 0,
          coveragePct: 0,
          far: 0
        });
      }
    }

    let maxH = 0, sumH = 0, bInCount = 0;
    for (const b of (scene.buildings || [])) {
      if (Math.hypot(b.cx, b.cy) > R) continue;
      const h = b.height || (b.floors || 3) * 3.3;
      const fl = Math.max(1, b.floors || Math.round(h / 3.3));
      bInCount++;
      sumH += h;
      if (h > maxH) maxH = h;

      for (const t of tiers) {
        if (h > t.min && h <= t.max || (t.min === 0 && h <= t.max)) {
          t.count++;
          t.area += b.area || 100;
          break;
        }
      }

      const cc = Math.max(0, Math.min(gridCols - 1, Math.floor((b.cx + R) / cellSizeM)));
      const rr = Math.max(0, Math.min(gridCols - 1, Math.floor((b.cy + R) / cellSizeM)));
      const cell = cells[rr * gridCols + cc];
      cell.footprint += b.area || 100;
      cell.floorArea += (b.area || 100) * fl;
      cell.count++;
    }

    let maxFar = 0.01;
    cells.forEach(c => {
      c.coveragePct = Math.min(95, (c.footprint / cellArea) * 100);
      c.far = c.floorArea / cellArea;
      if (c.far > maxFar) maxFar = c.far;
    });

    const totalB = Math.max(1, bInCount);
    tiers.forEach(t => { t.pct = Math.round((t.count / totalB) * 100); });

    return {
      tiers,
      cells,
      maxFar,
      meanHeight: bInCount ? Number((sumH / bInCount).toFixed(1)) : 0,
      maxHeight: Math.round(maxH),
      bldgCount: bInCount
    };
  }

  // ============================================================================
  // 8. ZERO-DEP ZIP + ESRI SHAPEFILE (.SHP/.DBF) & CSV POINT IMPORTERS
  // ============================================================================
  async function extractZipEntries(buffer) {
    const bytes = new Uint8Array(buffer);
    const dv = new DataView(buffer);

    // Find End of Central Directory (PK\x05\x06)
    let eocd = -1;
    for (let i = Math.max(0, bytes.length - 65560); i <= bytes.length - 22; i++) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
        eocd = i;
      }
    }
    if (eocd < 0) throw new Error("无效的 .zip 压缩包");

    const cdCount = dv.getUint16(eocd + 10, true);
    const cdOffset = dv.getUint32(eocd + 16, true);
    const files = {};
    let ptr = cdOffset;

    for (let k = 0; k < cdCount; k++) {
      if (dv.getUint32(ptr, true) !== 0x02014b50) break;
      const method = dv.getUint16(ptr + 10, true);
      const compSize = dv.getUint32(ptr + 20, true);
      const nameLen = dv.getUint16(ptr + 28, true);
      const extraLen = dv.getUint16(ptr + 30, true);
      const commentLen = dv.getUint16(ptr + 32, true);
      const localHdrOff = dv.getUint32(ptr + 42, true);
      const name = new TextDecoder("utf-8").decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (dv.getUint32(localHdrOff, true) !== 0x04034b50) continue;
      const lNameLen = dv.getUint16(localHdrOff + 26, true);
      const lExtraLen = dv.getUint16(localHdrOff + 28, true);
      const dataStart = localHdrOff + 30 + lNameLen + lExtraLen;
      const compSlice = bytes.subarray(dataStart, dataStart + compSize);

      let outBuf;
      if (method === 0) {
        outBuf = compSlice.slice().buffer;
      } else if (method === 8 && typeof DecompressionStream !== "undefined") {
        const ds = new DecompressionStream("deflate-raw");
        const writer = ds.writable.getWriter();
        writer.write(compSlice);
        writer.close();
        outBuf = await new Response(ds.readable).arrayBuffer();
      } else {
        continue;
      }
      files[name.toLowerCase()] = outBuf;
    }
    return files;
  }

  function parseDbfBuffer(buf) {
    if (!buf || buf.byteLength < 34) return [];
    const dv = new DataView(buf);
    const numRecs = dv.getUint32(4, true);
    const hdrLen = dv.getUint16(8, true);
    const recLen = dv.getUint16(10, true);
    const fields = [];
    let pos = 32;
    const dec = new TextDecoder("utf-8", { fatal: false });
    while (pos + 32 <= hdrLen && dv.getUint8(pos) !== 0x0d) {
      const fName = dec.decode(new Uint8Array(buf, pos, 11)).replace(/\0.*$/, "").trim();
      const fType = String.fromCharCode(dv.getUint8(pos + 11));
      const fLen = dv.getUint8(pos + 16);
      fields.push({ name: fName, type: fType, len: fLen });
      pos += 32;
    }
    const records = [];
    for (let r = 0; r < numRecs; r++) {
      let off = hdrLen + r * recLen + 1; // +1 skip deletion flag
      if (off + recLen - 1 > buf.byteLength) break;
      const props = {};
      for (const f of fields) {
        const raw = dec.decode(new Uint8Array(buf, off, f.len)).trim();
        off += f.len;
        if (f.type === "N" || f.type === "F") {
          const n = parseFloat(raw);
          props[f.name] = Number.isFinite(n) ? n : raw;
        } else {
          props[f.name] = raw;
        }
      }
      records.push(props);
    }
    return records;
  }

  async function parseShapefileZip(arrayBuffer, proj, nameHint = "Shapefile") {
    const entries = await extractZipEntries(arrayBuffer);
    const shpKey = Object.keys(entries).find(k => k.endsWith(".shp"));
    if (!shpKey) throw new Error("ZIP 压缩包中未找到 .shp 文件");
    const dbfKey = Object.keys(entries).find(k => k.endsWith(".dbf"));
    const attrs = dbfKey ? parseDbfBuffer(entries[dbfKey]) : [];

    const shpBuf = entries[shpKey];
    const dv = new DataView(shpBuf);
    const fileLenBytes = dv.getInt32(24, false) * 2;
    const shpType = dv.getInt32(32, true);
    const features = [];
    let off = 100;
    let recIdx = 0;

    // Check if shapefile coords are planar projected (>180) vs WGS-84 degrees
    const xmin = dv.getFloat64(36, true);
    const looksDeg = Math.abs(xmin) <= 180.5;
    if (!looksDeg) {
      throw new Error("当前浏览器仅直读经纬度坐标系 (WGS-84 / EPSG:4326) 的 Shapefile，请先在 QGIS/ArcGIS 转为 WGS-84 后打包上传");
    }

    while (off + 8 < Math.min(shpBuf.byteLength, fileLenBytes)) {
      const contentLen = dv.getInt32(off + 4, false) * 2;
      const recStart = off + 8;
      off = recStart + contentLen;
      if (recStart + 4 > shpBuf.byteLength) break;

      const rType = dv.getInt32(recStart, true);
      const props = attrs[recIdx] || {};
      recIdx++;
      if (rType === 0) continue;

      if (rType === 1 || rType === 11 || rType === 21) {
        const lng = dv.getFloat64(recStart + 4, true);
        const lat = dv.getFloat64(recStart + 12, true);
        const pt = proj.toLocal(lng, lat);
        features.push({ geomType: "Point", pt, props });
      } else if (rType === 3 || rType === 5 || rType === 13 || rType === 15 || rType === 23 || rType === 25) {
        const numParts = dv.getInt32(recStart + 36, true);
        const numPts = dv.getInt32(recStart + 40, true);
        const parts = [];
        for (let p = 0; p < numParts; p++) parts.push(dv.getInt32(recStart + 44 + p * 4, true));
        const ptsStart = recStart + 44 + numParts * 4;
        const rings = [];
        for (let p = 0; p < numParts; p++) {
          const sIdx = parts[p];
          const eIdx = p + 1 < numParts ? parts[p + 1] : numPts;
          const ring = [];
          for (let k = sIdx; k < eIdx; k++) {
            const pOff = ptsStart + k * 16;
            const lng = dv.getFloat64(pOff, true);
            const lat = dv.getFloat64(pOff + 8, true);
            ring.push(proj.toLocal(lng, lat));
          }
          if (ring.length >= 2) rings.push(ring);
        }
        const isPoly = (rType % 10 === 5);
        if (rings.length) {
          features.push({ geomType: isPoly ? "Polygon" : "LineString", rings, props });
        }
      }
    }

    return {
      id: `shp_${Date.now()}`,
      name: shpKey.split("/").pop().replace(/\.shp$/i, "") || nameHint,
      kind: shpType % 10 === 5 ? "polygon" : (shpType % 10 === 3 ? "line" : "point"),
      visible: true,
      color: "#f43f5e",
      features
    };
  }

  function parseCsvPoints(csvText, proj, isGcj02 = false, name = "CSV 点位") {
    const lines = String(csvText || "").trim().split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error("CSV 文件内容为空或缺少数据行");

    const sep = lines[0].includes("\t") ? "\t" : ",";
    const headers = lines[0].split(sep).map(s => s.trim().replace(/^"|"$/g, ""));
    const low = headers.map(h => h.toLowerCase());

    const lngIdx = low.findIndex(h => /^(lng|lon|long|longitude|x|经度)$/.test(h) || /经度|lng|lon/.test(h));
    const latIdx = low.findIndex(h => /^(lat|latitude|y|纬度)$/.test(h) || /纬度|lat/.test(h));
    if (lngIdx < 0 || latIdx < 0) {
      throw new Error("未在 CSV 表头中找到经度 (lng/lon/经度) 或纬度 (lat/纬度) 列");
    }
    const nameIdx = low.findIndex(h => /name|title|label|名称|标题|点名/.test(h));
    const valIdx = low.findIndex(h => /val|weight|count|num|数值|权重|评分/.test(h));

    const features = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(sep).map(s => s.trim().replace(/^"|"$/g, ""));
      let lng = parseFloat(cols[lngIdx]);
      let lat = parseFloat(cols[latIdx]);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      if (isGcj02 && typeof NS.gcj02ToWgs84 === "function") {
        [lat, lng] = NS.gcj02ToWgs84(lat, lng);
      }
      const pt = proj.toLocal(lng, lat);
      const val = valIdx >= 0 && Number.isFinite(parseFloat(cols[valIdx])) ? parseFloat(cols[valIdx]) : 1;
      const lbl = nameIdx >= 0 ? cols[nameIdx] : `P${i}`;
      features.push({
        geomType: "Point",
        pt,
        props: { name: lbl, value: val }
      });
    }

    if (!features.length) throw new Error("未解析到有效经纬度点位");
    return {
      id: `csv_${Date.now()}`,
      name,
      kind: "point",
      visible: true,
      color: "#fbbf24",
      features
    };
  }

  // ============================================================================
  // 9. STANDARD GEOJSON (WGS-84) & LAYERED AUTOCAD (.DXF) EXPORTERS
  // ============================================================================
  function buildStandardGeoJson(scene, contours = [], customLayers = []) {
    const proj = scene.proj || NS.createSiteProjector(scene.meta.lng, scene.meta.lat);
    const toWgs = p => proj.toLngLat(p[0], p[1]);
    const feats = [];

    for (const b of (scene.buildings || [])) {
      if (!b.outer || b.outer.length < 3) continue;
      const outer = b.outer.map(toWgs);
      outer.push(outer[0]);
      const rings = [outer];
      for (const inn of (b.inners || [])) {
        if (inn.length >= 3) {
          const r = inn.map(toWgs);
          r.push(r[0]);
          rings.push(r);
        }
      }
      feats.push({
        type: "Feature",
        properties: { layer: "buildings", name: b.name || "", height: b.height || 10, floors: b.floors || 3, use: b.use || "unk" },
        geometry: { type: "Polygon", coordinates: rings }
      });
    }

    for (const r of (scene.roads || [])) {
      if (!r.pts || r.pts.length < 2) continue;
      feats.push({
        type: "Feature",
        properties: { layer: "roads", cls: r.cls || "", rank: r.rank || 3, name: r.name || "" },
        geometry: { type: "LineString", coordinates: r.pts.map(toWgs) }
      });
    }

    for (const w of (scene.waterPolys || [])) {
      if (!w.outer || w.outer.length < 3) continue;
      const ring = w.outer.map(toWgs);
      ring.push(ring[0]);
      feats.push({ type: "Feature", properties: { layer: "water" }, geometry: { type: "Polygon", coordinates: [ring] } });
    }

    for (const pk of (scene.parks || [])) {
      if (!pk.outer || pk.outer.length < 3) continue;
      const ring = pk.outer.map(toWgs);
      ring.push(ring[0]);
      feats.push({ type: "Feature", properties: { layer: "parks", name: pk.name || "" }, geometry: { type: "Polygon", coordinates: [ring] } });
    }

    for (const c of contours) {
      if (!c.segs || !c.segs.length) continue;
      feats.push({
        type: "Feature",
        properties: { layer: "contours", elevation_m: c.elev, is_major: !!c.isMajor },
        geometry: { type: "MultiLineString", coordinates: c.segs.map(s => [toWgs(s[0]), toWgs(s[1])]) }
      });
    }

    for (const cl of customLayers) {
      if (!cl.visible) continue;
      for (const f of cl.features) {
        if (f.geomType === "Point") {
          feats.push({ type: "Feature", properties: Object.assign({ layer: cl.name }, f.props), geometry: { type: "Point", coordinates: toWgs(f.pt) } });
        } else if (f.geomType === "LineString") {
          feats.push({ type: "Feature", properties: Object.assign({ layer: cl.name }, f.props), geometry: { type: "LineString", coordinates: f.rings[0].map(toWgs) } });
        } else if (f.geomType === "Polygon") {
          const rings = f.rings.map(rg => { const a = rg.map(toWgs); a.push(a[0]); return a; });
          feats.push({ type: "Feature", properties: Object.assign({ layer: cl.name }, f.props), geometry: { type: "Polygon", coordinates: rings } });
        }
      }
    }

    return {
      type: "FeatureCollection",
      name: scene.meta.name || "LandNap_GIS_Export",
      crs: { type: "name", properties: { name: "urn:ogc:def:crs:OGC:1.3:CRS84" } },
      features: feats
    };
  }

  function buildCadDxf(scene, contours = [], customLayers = []) {
    const out = [
      "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n",
      "0\nSECTION\n2\nENTITIES\n"
    ];
    const addPoly = (pts, layer, closed, elev = 0) => {
      if (!pts || pts.length < 2) return;
      let s = `0\nPOLYLINE\n8\n${layer}\n66\n1\n70\n${closed ? 1 : 0}\n30\n${elev.toFixed(2)}\n`;
      for (const p of pts) {
        // Flip local +Y (South) -> CAD +Y (North)!
        s += `0\nVERTEX\n8\n${layer}\n10\n${p[0].toFixed(3)}\n20\n${(-p[1]).toFixed(3)}\n30\n${elev.toFixed(2)}\n`;
      }
      s += `0\nSEQEND\n8\n${layer}\n`;
      out.push(s);
    };
    const addPoint = (pt, layer) => {
      out.push(`0\nPOINT\n8\n${layer}\n10\n${pt[0].toFixed(3)}\n20\n${(-pt[1]).toFixed(3)}\n30\n0.0\n`);
    };

    const R = (scene.meta && scene.meta.radius) || 600;
    const redRing = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      redRing.push([Math.cos(a) * R, Math.sin(a) * R]);
    }
    addPoly(redRing, "SITE_REDLINE", true, 0);

    for (const b of (scene.buildings || [])) addPoly(b.outer, "BUILDINGS", true, b.height || 10);
    for (const r of (scene.roads || [])) addPoly(r.pts, (r.rank || 3) <= 2 ? "ROADS_MAJOR" : "ROADS_MINOR", false, 0);
    for (const w of (scene.waterPolys || [])) addPoly(w.outer, "WATER", true, 0);
    for (const ww of (scene.waterways || [])) addPoly(ww.pts, "WATERWAY", false, 0);
    for (const pk of (scene.parks || [])) addPoly(pk.outer, "GREEN_PARKS", true, 0);
    for (const c of contours) {
      const lyr = c.isMajor ? "CONTOURS_MAJOR" : "CONTOURS_MINOR";
      for (const seg of (c.segs || [])) addPoly(seg, lyr, false, c.elev);
    }
    for (const cl of customLayers) {
      if (!cl.visible) continue;
      for (const f of cl.features) {
        if (f.geomType === "Point") addPoint(f.pt, "GIS_IMPORT");
        else if (f.geomType === "LineString") addPoly(f.rings[0], "GIS_IMPORT", false, 0);
        else if (f.geomType === "Polygon") f.rings.forEach(rg => addPoly(rg, "GIS_IMPORT", true, 0));
      }
    }

    out.push("0\nENDSEC\n0\nEOF\n");
    return out.join("");
  }

  function downloadTextFile(text, filename, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function exportStandardGeoJson(scene, contours, customLayers, filename) {
    const gj = buildStandardGeoJson(scene, contours, customLayers);
    downloadTextFile(JSON.stringify(gj, null, 2), filename || "LandNap_GIS.geojson", "application/geo+json;charset=utf-8");
    return gj;
  }

  function exportCadDxf(scene, contours, customLayers, filename) {
    const dxf = buildCadDxf(scene, contours, customLayers);
    downloadTextFile(dxf, filename || "LandNap_GIS_Site.dxf", "application/dxf");
    return dxf;
  }

  NS.GIS_ENGINE = {
    fetchDemGrid,
    computeTerrainDerivatives,
    extractContours,
    computeBufferField,
    countBuildingsInRings,
    computePoiKde,
    computeVoronoiField,
    computeBuildingChoropleth,
    parseShapefileZip,
    parseCsvPoints,
    buildStandardGeoJson,
    buildCadDxf,
    exportStandardGeoJson,
    exportCadDxf
  };
})(window.LandNap);
