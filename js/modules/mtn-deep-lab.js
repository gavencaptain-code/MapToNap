window.LandNap = window.LandNap || {};

(function (NS) {
  const DM = NS.DEEP_MATH;
  const W3D = NS.WHATIF_3D;

  const STUDIES = [
    { id: "day", code: "01", name: "场地的一天", en: "A day in the site" },
    { id: "walk", code: "02", name: "步行脉冲", en: "Walk pulse" },
    { id: "see", code: "03", name: "视域雷达", en: "Sightlines" },
    { id: "impact", code: "04", name: "方案影响", en: "Design impact" },
    { id: "fifteen", code: "05", name: "15 分钟城市", en: "15-minute city" },
    { id: "flow", code: "06", name: "人流模拟", en: "Footfall" },
    { id: "syntax", code: "07", name: "空间句法", en: "Space syntax" },
    { id: "whatif", code: "08", name: "假如…？", en: "WHAT IF?" }
  ];

  // Exact MapToNap Study 01 POI Legend Palette (with realistic opening hours including late-night bars/hotels!)
  const DAY_POI_CATS = [
    { id: "food", name: "餐饮", col: "#e8915a", open: [8.0, 23.2] },
    { id: "shop", name: "商店", col: "#e2b45a", open: [9.5, 20.0] },
    { id: "night", name: "夜生活", col: "#9b80dc", open: [18.0, 26.0] },
    { id: "culture", name: "文化", col: "#5aa3c4", open: [10.0, 19.0] },
    { id: "service", name: "服务", col: "#6aae8e", open: [8.5, 18.5] },
    { id: "hotel", name: "住宿", col: "#d57a80", open: [0.0, 24.5] },
    { id: "office", name: "办公", col: "#9aa3ae", open: [8.5, 18.5] }
  ];

  const TREE_SPECIES = ["混合", "圆冠", "针叶", "白桦", "柱形", "开花", "垂柳"];

  function fmtHHMM(hr) {
    const wrapped = ((hr % 24) + 24) % 24;
    const h = Math.floor(wrapped);
    const m = Math.floor((wrapped - h) * 60);
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpRgb(c1, c2, t) {
    t = Math.max(0, Math.min(1, t));
    return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
  }

  // Exact MapToNap Continuous Solar-Altitude Day -> Lavender Dusk -> Blue-Hour -> Midnight Night Theme!
  function getDayNightTheme(altDeg) {
    // Keyframes sampled directly from MapToNap live renders (Day > 9°, Dusk ~1.5°, Blue-Hour -2.2°, Night <= -6°)
    const K = [
      { a: -6.5, bg: [14, 17, 24], gnd: [19, 23, 34], wat: [11, 18, 32], pk: [20, 38, 34], bld: [26, 30, 41], str: [44, 52, 72], rd: [46, 52, 68], night: 1.0, darkText: false },
      { a: -2.0, bg: [26, 34, 56], gnd: [31, 41, 64], wat: [21, 34, 56], pk: [29, 53, 48], bld: [40, 48, 68], str: [62, 74, 102], rd: [58, 66, 88], night: 0.86, darkText: false },
      { a: 1.8, bg: [200, 203, 224], gnd: [208, 211, 228], wat: [86, 110, 146], pk: [122, 152, 122], bld: [140, 145, 170], str: [178, 184, 204], rd: [188, 192, 208], night: 0.38, darkText: true },
      { a: 9.0, bg: [255, 255, 255], gnd: [255, 255, 255], wat: [141, 166, 194], pk: [154, 184, 138], bld: [95, 95, 95], str: [130, 130, 130], rd: [227, 229, 232], night: 0.0, darkText: true }
    ];
    let lo = K[0], hi = K[K.length - 1], t = 0;
    if (altDeg <= K[0].a) { lo = hi = K[0]; t = 0; }
    else if (altDeg >= K[K.length - 1].a) { lo = hi = K[K.length - 1]; t = 0; }
    else {
      for (let i = 1; i < K.length; i++) {
        if (altDeg <= K[i].a) { lo = K[i - 1]; hi = K[i]; t = (altDeg - lo.a) / (hi.a - lo.a); break; }
      }
    }
    const nightGlow = lerp(lo.night, hi.night, t);
    const isDark = altDeg < -0.2;
    return {
      bg: lerpRgb(lo.bg, hi.bg, t),
      ground: lerpRgb(lo.gnd, hi.gnd, t),
      water: lerpRgb(lo.wat, hi.wat, t),
      park: lerpRgb(lo.pk, hi.pk, t),
      bldg: lerpRgb(lo.bld, hi.bld, t),
      bldgStroke: lerpRgb(lo.str, hi.str, t),
      road: lerpRgb(lo.rd, hi.rd, t),
      nightGlow,
      isDark,
      textMain: isDark ? "#f4f5f8" : "#18181b",
      textSub: isDark ? "#cbd5e1" : "#52525b",
      halo: isDark ? "rgba(14,18,30,0.88)" : "rgba(255,255,255,0.92)",
      frameStroke: isDark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.22)"
    };
  }

  // Distance-graded terracotta ramp for Study 02 Walk Pulse (Exact MapToNap deep rust -> sienna -> soft apricot!)
  function walkPulseColor(frac) {
    const f = Math.max(0, Math.min(1, frac));
    if (f < 0.45) return lerpRgb([152, 42, 28], [202, 86, 56], f / 0.45);
    return lerpRgb([202, 86, 56], [232, 152, 114], (f - 0.45) / 0.55);
  }

  function haloText(ctx, text, x, y, font, fill = "#141414", align = "left", haloCol = "rgba(255,255,255,0.92)") {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = align;
    ctx.lineJoin = "round";
    ctx.strokeStyle = haloCol;
    ctx.lineWidth = 4.8;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function pillBadge(ctx, text, x, y, bg = "#ffffff", fg = "#141414", border = "rgba(0,0,0,0.16)", font = "600 10.5px Inter, 'Noto Sans SC', sans-serif", dotCol = null, radius = 10) {
    ctx.save();
    ctx.font = font;
    const tw = ctx.measureText(text).width;
    const padX = 8, dotW = dotCol ? 10 : 0;
    const bw = tw + padX * 2 + dotW, bh = 20;
    const rx = x - bw / 2, ry = y - bh / 2;
    ctx.shadowColor = "rgba(0,0,0,0.14)"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(rx, ry, bw, bh, radius); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 0.95; ctx.stroke(); }
    if (dotCol) {
      ctx.beginPath(); ctx.arc(rx + padX + 3, y, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = dotCol; ctx.fill();
    }
    ctx.fillStyle = fg; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(text, rx + padX + dotW, y + 0.5);
    ctx.restore();
  }

  // Ultra-delicate 45-degree fine coral hatch for Study 03 (softer & finer than harsh thick stripes!)
  function createDelicateCoralHatch(ctx) {
    const p = document.createElement("canvas");
    p.width = 6; p.height = 6;
    const c = p.getContext("2d");
    c.strokeStyle = "rgba(216, 68, 58, 0.34)";
    c.lineWidth = 0.72;
    c.beginPath();
    c.moveTo(-1, 7); c.lineTo(7, -1);
    c.moveTo(-1, 1); c.lineTo(1, -1);
    c.moveTo(5, 7); c.lineTo(7, 5);
    c.stroke();
    return ctx.createPattern(p, "repeat");
  }

  // Subtle film grain pattern (for 噪点：开/关)
  function createGrainPattern(ctx) {
    const p = document.createElement("canvas");
    p.width = 64; p.height = 64;
    const c = p.getContext("2d");
    const img = c.createImageData(64, 64);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 11;
    }
    c.putImageData(img, 0, 0);
    return ctx.createPattern(p, "repeat");
  }

  // ============================================================================
  // MASTER 1:1 MAPTONAP DEEP LAB MOUNT FUNCTION (2x RETINA HD + 3D STUDY 08!)
  // ============================================================================
  NS.mountMtnDeepLab = function (host, scene, globalStyle) {
    if (host._dlAbort) { try { host._dlAbort.abort(); } catch {} }
    const abortCtl = new AbortController();
    host._dlAbort = abortCtl;
    const sig = abortCtl.signal;

    const radiusM = scene.meta.radius || 600;
    const cityName = scene.meta.name;

    // Build wide high-precision street graph out to 1,380m (walkable studies) + dedicated clean surface street-axis graph for Study 07 Space Syntax!
    const graphRadM = Math.max(radiusM * 2.25, 1360);
    const roadGraph = DM.buildRoadGraph(scene.roads, 11, graphRadM, false);
    const syntaxGraph = DM.buildRoadGraph(scene.roads, 14, radiusM * 1.25, true);
    const syntaxRealEdgeCount = syntaxGraph.edges.filter(e => !e.isStitch && Math.hypot(e.midX, e.midY) <= radiusM * 1.05).length;

    const bldgBounds = scene.buildings.map((b, idx) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of b.outer) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      }
      return { idx, b, minX, maxX, minY, maxY };
    });
    const parkBounds = scene.parks.map(p => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      if (p.outer) {
        for (const pt of p.outer) {
          if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1];
        }
      }
      return { p, minX, maxX, minY, maxY };
    });
    const [initOpenX, initOpenY] = DM.findOpenObserverPoint(0, 0, bldgBounds, roadGraph);
    const needsByCat = DM.buildEightNeedsPois(scene, roadGraph);

    // Semantically classify every real Overpass/MVT POI (shops, markets, hospitals, dining, culture, hotels, offices!)
    function classifyVenueCat(p, idx) {
      const k = ((p.cat || "") + " " + (p.name || "")).toLowerCase();
      if (/restaurant|cafe|fast_food|food|tea|餐|饭|面|茶|咖啡|火锅|酒楼/.test(k)) return DAY_POI_CATS[0];
      if (/shop|supermarket|market|mall|convenience|bakery|grocery|商铺|超市|市场|菜场|商场|百货|便利/.test(k)) return DAY_POI_CATS[1];
      if (/bar|pub|nightclub|ktv|酒馆|酒吧/.test(k)) return DAY_POI_CATS[2];
      if (/museum|library|theatre|cinema|arts|gallery|博物|图书|剧院|影院|文化|美术/.test(k)) return DAY_POI_CATS[3];
      if (/hospital|clinic|pharmacy|doctors|bank|school|post|医院|诊所|药房|药店|银行|学校|卫生/.test(k)) return DAY_POI_CATS[4];
      if (/hotel|lodging|hostel|宾馆|酒店|民宿/.test(k)) return DAY_POI_CATS[5];
      if (/office|company|大厦|写字楼|中心/.test(k)) return DAY_POI_CATS[6];
      return DAY_POI_CATS[idx % DAY_POI_CATS.length];
    }
    const venues = [];
    for (let i = 0; i < scene.pois.length; i++) {
      const p = scene.pois[i];
      if (Math.hypot(p.x, p.y) > radiusM * 0.98) continue;
      const cat = classifyVenueCat(p, i);
      venues.push({ x: p.x, y: p.y, cat, name: p.name || cat.name, rawCat: p.cat || "" });
      if (venues.length >= 1320) break;
    }
    if (venues.length < 240) {
      const step = Math.max(1, Math.floor(scene.buildings.length / 280));
      for (let i = 0; i < scene.buildings.length; i += step) {
        const b = scene.buildings[i];
        if (Math.hypot(b.cx, b.cy) > radiusM * 0.96) continue;
        const cat = DAY_POI_CATS[(i * 5) % DAY_POI_CATS.length];
        venues.push({ x: b.cx + ((i % 3) - 1) * 4, y: b.cy + ((i % 5) - 2) * 3, cat, name: b.name || cat.name, rawCat: "" });
      }
    }
    const transitStops = needsByCat.transit.slice(0, 32);

    // Preload 1600px 2x HD Google Satellite (WGS-84) & GCJ-02-Aligned Chinese Street/POI Map!
    let satImg = null, streetImg = null;
    if (scene.googleSatUrl) {
      const im = new Image();
      im.onload = () => { satImg = im; if (cvs && cvs.isConnected) draw(); };
      im.src = scene.googleSatUrl;
    }
    if (scene.googleStreetUrl) {
      const im2 = new Image();
      im2.onload = () => { streetImg = im2; if (cvs && cvs.isConnected) draw(); };
      im2.src = scene.googleStreetUrl;
    }

    // Global Deep Lab State (persisted across site switches on window.LandNap._dlUiState!)
    const uiState = (NS._dlUiState = NS._dlUiState || {
      activeStudy: "day",
      cropShape: (globalStyle && globalStyle.crop === "square") ? "square" : "circle",
      grainOn: true,
      baseLayer: (globalStyle && globalStyle.baseMode === "google_street") ? "street"
               : (globalStyle && globalStyle.baseMode === "google_sat") ? "sat" : "vector"
    });
    let activeStudy = uiState.activeStudy;
    let cropShape = uiState.cropShape; // "circle" | "square"
    let grainOn = uiState.grainOn;
    let baseLayer = uiState.baseLayer; // "vector" | "street" (GCJ-02 zero-shift shops/markets/hospitals!) | "sat" (WGS-84 HD Satellite!)
    let showConclusions = false;
    let rafId = null;
    sig.addEventListener("abort", () => { if (rafId) cancelAnimationFrame(rafId); });

    // 2x / 3x Retina HiDPI logical dimensions
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
    let cssW = 860, cssH = 560;

    // Study 01 (Day on Site + Crisp Real-Time Attached Shadows + Dusk/Night Glowing Lights!) state
    let s01Season = "today";
    const seasonDecl = { today: -22.3, spring: 0, summer: 23.44, autumn: 0, winter: -23.44 };
    const seasonLabel = { today: "今天 · 12月5日", spring: "春分 · 3月20日", summer: "夏至 · 6月21日", autumn: "秋分 · 9月22日", winter: "冬至 · 12月21日" };
    let s01Mode = "live"; // "live" | "sunhours"
    let s01Hour = 9.5; // Crisp morning oblique sun so bold moving attached shadows are immediately visible globally & in China!
    let s01Weekday = "周六";
    let s01Speed = 48;
    let s01Playing = true;
    const s01Layers = { shadow: true, places: true, heat: false, transit: true };
    const sunHoursCache = new Map();

    // Study 02 (Walk Pulse — Stops & Holds at Limit + Dynamic Scale-Out!) state
    let s02LimitMin = 10; // 5 | 10 | 15
    let s02Pace = 80; // 80 m/min | 50 m/min
    let s02Speed = 1.0;
    let s02Ox = initOpenX, s02Oy = initOpenY;
    let s02CurrMin = 0.2;
    let s02Playing = true;
    let s02Finished = false;
    let s02ViewMode = "pulse"; // "pulse" | "siteheat"
    let s02GraphRes = null;
    let s02HeatCanvas = null;

    // Study 03 (Sightlines / Isovist — Soft Radial Fade + Luminous Halo + VGA!) state
    let s03Ox = initOpenX, s03Oy = initOpenY;
    let s03View = "point"; // "point" | "vga"
    let s03Sweep = 1.0;
    let s03Iso = null;
    let s03Vga = null;
    let s03Dragging = false;

    // Study 04 (Design Impact) state
    let s04Tool = "rect";
    const defBlkPos = (() => {
      const cands = [[-12, -88], [45, -72], [-75, 25], [22, 62], [0, -45]];
      for (const [cx, cy] of cands) {
        const blocked = bldgBounds.some(bb => cx >= bb.minX - 6 && cx <= bb.maxX + 6 && cy >= bb.minY - 6 && cy <= bb.maxY + 6);
        if (!blocked) return [cx, cy];
      }
      return [0, -78];
    })();
    let s04Blocks = [{ id: "A", cx: defBlkPos[0], cy: defBlkPos[1], w: 62, d: 34, ang: 0, floors: 8 }];
    let s04SelIdx = 0;
    let s04Layer = "sun"; // "sun" | "view" | "walk"
    let s04Day = "winter";
    let s04SunView = "delta"; // "delta" | "swipe"
    let s04SwipeX = 0.5;
    let s04DragMode = null;

    // Study 05 (15-Minute City) state
    let s05Thresh = 15;
    let s05Ox = initOpenX, s05Oy = initOpenY;
    let s05Result = null;

    // Study 06 (Footfall Simulation — Continuous Congestion-Coupled Flowing Pedestrians!) state
    let s06Day = "wd";
    let s06Hour = 8.45;
    let s06Playing = true;
    let s06Combo = "none";
    let s06ShowDots = true;
    let s06Ox = initOpenX, s06Oy = initOpenY;
    let s06FlowBase = null;
    let s06Walkers = []; // continuous intersection-traversing walkers!

    // Study 07 (Space Syntax — Selective Angular Core Hierarchy!) state
    let s07Metric = "int"; // "int" | "ch"
    let s07Radius = 800; // 400 | 800 | 1200
    let s07SelEdge = -1;
    const syntaxCache = new Map();

    // Study 08 (WHAT IF? — Interactive 3D White-Clay Architectural Massing Model!) state
    let s08ScnKey = "A";
    let s08Tool = "bld"; // "bld" | "road" | "block" | "tree"
    let s08Lens = "sun"; // "sun" | "walk" | "view" | "tree"
    let s08Day = "spring";
    let s08Hour = 13.5;
    let s08SelBldg = -1;
    let s08HoverBldg = -1;
    let s08TreeSpecies = "圆冠";
    let s08ShowHint = true;
    const s08Cam = W3D.createCamera(radiusM);
    const s08HitCache = [];
    let s08LastCamMath = null;
    let s08PtrDown = null; // { x, y, btn, shift, moved }
    const s08Scenarios = {
      A: { bldgOverrides: {}, closedEdges: new Set(), newBlocks: [], trees: [] },
      B: { bldgOverrides: {}, closedEdges: new Set(), newBlocks: [], trees: [] }
    };

    function getBlockOuter(blk) {
      if (blk.pts) return blk.pts;
      const hw = blk.w / 2, hd = blk.d / 2, rad = ((blk.ang || 0) * Math.PI) / 180;
      const c = Math.cos(rad), s = Math.sin(rad);
      return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [blk.cx + x * c - y * s, blk.cy + x * s + y * c]);
    }

    // Auto-scale display radius for Study 02 so 5 / 10 / 15 min coverage ALWAYS frames cleanly inside the circle!
    function getWalkViewRadiusM() {
      const targetReachM = s02LimitMin * s02Pace;
      return Math.min(1320, Math.max(radiusM, Math.round(targetReachM * 1.16)));
    }

    // Dynamic display scale for Study 05 (5 / 10 / 15 分钟城市 adapts map zoom to selected time!)
    function getFifteenViewRadiusM() {
      if (s05Thresh <= 5) return Math.min(radiusM, 480);
      if (s05Thresh <= 10) return Math.max(radiusM, 740);
      return Math.min(1180, Math.max(radiusM, 960));
    }

    // Recompute Study 02 Dijkstra
    function recomputeWalkPulse() {
      const startNode = DM.findNearestNode(roadGraph, s02Ox, s02Oy);
      const maxM = 15 * s02Pace + 120;
      const res = DM.runDijkstra(roadGraph, startNode, maxM);
      const stopArr = transitStops.map(st => {
        const nid = st.nodeId >= 0 ? st.nodeId : DM.findNearestNode(roadGraph, st.x, st.y);
        const dm = nid >= 0 ? res.dist[nid] : Infinity;
        return { x: st.x, y: st.y, name: st.name || "站点", distM: dm, min: dm / s02Pace };
      }).filter(x => x.distM < maxM).sort((a, b) => a.distM - b.distM);

      const evalRad = getWalkViewRadiusM();
      const totalEdgesIn = roadGraph.edges.filter(e => !e.isStitch && Math.hypot(e.midX, e.midY) <= evalRad).length || 1;
      const reachedAt = minLim => {
        const limM = minLim * s02Pace;
        let cnt = 0;
        for (const e of roadGraph.edges) {
          if (!e.isStitch && Math.hypot(e.midX, e.midY) <= evalRad && Math.min(res.dist[e.a], res.dist[e.b]) <= limM) cnt++;
        }
        return Math.min(100, Math.round((cnt / totalEdgesIn) * 100));
      };
      const venuesAt = minLim => {
        const limM = minLim * s02Pace;
        let c = 0;
        for (const v of venues) {
          if (Math.hypot(v.x - s02Ox, v.y - s02Oy) <= limM * 0.85) c++;
        }
        return c;
      };

      s02GraphRes = {
        startNode, dist: res.dist, prev: res.prev, stopArr,
        reachPct5: reachedAt(5), reachPct10: reachedAt(10), reachPct15: reachedAt(15),
        venues5: venuesAt(5), venues10: venuesAt(10),
        nearestTransitMin: (transitStops.length > 0 && stopArr.length > 0) ? Math.max(1, Math.round(stopArr[0].min)) : null
      };
    }

    function ensureWalkSiteHeat() {
      if (s02HeatCanvas) return;
      const N = 40;
      const cvsH = document.createElement("canvas");
      cvsH.width = N; cvsH.height = N;
      const hctx = cvsH.getContext("2d");
      const img = hctx.createImageData(N, N);
      const vals = new Float32Array(N * N);
      let maxV = 1;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const mx = ((x / (N - 1)) * 2 - 1) * radiusM;
          const my = ((y / (N - 1)) * 2 - 1) * radiusM;
          let score = 0;
          for (let k = 0; k < venues.length; k += 4) {
            const d = Math.hypot(venues[k].x - mx, venues[k].y - my);
            if (d < 360) score += (360 - d) / 360;
          }
          for (const st of transitStops) {
            const d = Math.hypot(st.x - mx, st.y - my);
            if (d < 320) score += 2.2 * (320 - d) / 320;
          }
          vals[y * N + x] = score;
          if (score > maxV) maxV = score;
        }
      }
      for (let i = 0; i < vals.length; i++) {
        const t = Math.pow(vals[i] / maxV, 0.8);
        const p = i * 4;
        img.data[p] = Math.round(lerp(248, 168, t));
        img.data[p + 1] = Math.round(lerp(236, 56, t));
        img.data[p + 2] = Math.round(lerp(222, 42, t));
        img.data[p + 3] = Math.round(50 + t * 175);
      }
      hctx.putImageData(img, 0, 0);
      s02HeatCanvas = cvsH;
    }

    function triggerIsovist(ox, oy, animateSweep = true) {
      s03Ox = ox; s03Oy = oy;
      s03Iso = DM.computeIsovist1080(ox, oy, bldgBounds, venues, scene.parks, Math.min(520, radiusM * 0.94), 720);
      s03Sweep = animateSweep ? 0.02 : 1.0;
      if (animateSweep) startLoop();
    }

    // Recompute Study 05 15-Minute City (Exact Un-Snapped Dijkstra Routes!)
    function recomputeFifteen() {
      const startNode = DM.findNearestNode(roadGraph, s05Ox, s05Oy);
      const dij = DM.runDijkstra(roadGraph, startNode, 2400);
      const routes = DM.NEED_CATS.map(nc => {
        const list = needsByCat[nc.id] || [];
        let best = null, bestD = Infinity;
        for (const p of list) {
          if (p.nodeId >= 0 && dij.dist[p.nodeId] < bestD) { bestD = dij.dist[p.nodeId]; best = p; }
        }
        const pathPts = best ? DM.tracePath(roadGraph, dij.prev, best.nodeId, dij.prevEdge) : [];
        const mins = best ? Math.max(1, Math.round(bestD / 80)) : 18;
        return { cat: nc, poi: best, distM: bestD, mins, pathPts };
      });
      const maxMin = Math.max(...routes.map(r => r.mins));
      const withinCnt = routes.filter(r => r.mins <= s05Thresh).length;
      const evalRad = getFifteenViewRadiusM();
      const edgeMinAll = new Float32Array(roadGraph.edges.length);
      let okStreets = 0, totalStreets = 0;
      for (let i = 0; i < roadGraph.edges.length; i++) {
        const e = roadGraph.edges[i];
        if (e.isStitch || Math.hypot(e.midX, e.midY) > evalRad * 1.08) continue;
        totalStreets++;
        let worstM = 0;
        for (const nc of DM.NEED_CATS) {
          let nearD = Infinity;
          for (const p of needsByCat[nc.id]) {
            const d = Math.hypot(p.x - e.midX, p.y - e.midY) * 1.24;
            if (d < nearD) nearD = d;
          }
          if (nearD > worstM) worstM = nearD;
        }
        const mAll = worstM / 80;
        edgeMinAll[i] = mAll;
        if (mAll <= s05Thresh) okStreets++;
      }
      s05Result = { startNode, dist: dij.dist, routes, maxMin, withinCnt, edgeMinAll, pctStreetsOk: totalStreets ? Math.round((okStreets / totalStreets) * 100) : 0 };
    }

    function getSyntax(rad) {
      if (!syntaxCache.has(rad)) syntaxCache.set(rad, DM.computeSpaceSyntax(syntaxGraph, rad, radiusM));
      return syntaxCache.get(rad);
    }

    // Study 06 Gravity Footfall Base + MapToNap-Calibrated Continuous Pedestrians!
    function ensureFootfallBase() {
      if (s06FlowBase) return;
      const roadSyn = DM.computeSpaceSyntax(roadGraph, 800, radiusM);
      const weights = new Float32Array(roadGraph.edges.length);
      const nearShop = new Float32Array(roadGraph.edges.length);
      const nearGreen = new Uint8Array(roadGraph.edges.length);
      let maxW = 0.01;
      for (let i = 0; i < roadGraph.edges.length; i++) {
        const e = roadGraph.edges[i];
        if (e.isStitch) continue;
        let sh = 0;
        for (let k = 0; k < venues.length; k += 2) {
          if (Math.hypot(venues[k].x - e.midX, venues[k].y - e.midY) < 42) sh++;
        }
        nearShop[i] = sh;
        for (const pk of scene.parks) {
          if (Math.hypot(pk.cx - e.midX, pk.cy - e.midY) < Math.sqrt(pk.area) * 0.7 + 30) { nearGreen[i] = 1; break; }
        }
        const chNorm = Math.min(1.2, roadSyn.choice[i] / roadSyn.maxCh);
        const w = Math.pow(chNorm, 1.15) * 0.58 + Math.min(1, sh / 5) * 0.30 + (e.rank === 1 ? 0.36 : e.rank === 2 ? 0.22 : 0.02);
        weights[i] = w;
        if (w > maxW) maxW = w;
      }
      const cdf = [];
      let cumW = 0;
      for (let i = 0; i < weights.length; i++) {
        const e = roadGraph.edges[i];
        if (e.isStitch) { weights[i] = 0; continue; }
        weights[i] = (weights[i] / maxW) * 100;
        if (Math.hypot(e.midX, e.midY) <= radiusM * 1.02 && weights[i] > 16) {
          cumW += Math.pow(weights[i] / 100, 2.35) * Math.max(8, e.len);
          cdf.push({ eIdx: i, cum: cumW });
        }
      }
      // MapToNap-calibrated pedestrian count (240 agents weighted strictly by avenue congestion^2.35, natural calm stroll velocity!)
      s06Walkers = [];
      for (let k = 0; k < 240 && cdf.length; k++) {
        const r = ((k + 0.37) / 240) * cumW;
        let lo = 0, hi = cdf.length - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m].cum < r) lo = m + 1; else hi = m; }
        const eIdx = cdf[lo].eIdx;
        const forward = k % 2 === 0;
        s06Walkers.push({
          eIdx,
          fromA: forward,
          t: (k * 0.618033) % 1,
          baseSpd: 0.22 + (k % 5) * 0.045 // realistic smooth MapToNap pedestrian strolling pace
        });
      }
      s06FlowBase = { weights, nearShop, nearGreen };
    }

    function hourlyFootfallFactor(hr, dayType) {
      if (dayType === "sat") {
        return 0.14 + 0.86 * Math.exp(-Math.pow((hr - 15.5) / 4.2, 2)) + 0.22 * Math.exp(-Math.pow((hr - 20.5) / 2.2, 2));
      }
      return 0.10 + 0.58 * Math.exp(-Math.pow((hr - 8.5) / 1.8, 2)) + 0.72 * Math.exp(-Math.pow((hr - 12.8) / 2.0, 2)) + 0.92 * Math.exp(-Math.pow((hr - 18.0) / 2.3, 2));
    }

    function getSunHoursFor(declKey, extraBlocks = null) {
      const k = declKey + (extraBlocks ? "_ext_" + extraBlocks.map(b => `${b.cx},${b.cy},${b.w},${b.d},${b.floors},${b.ang}`).join(";") : "");
      if (sunHoursCache.has(k)) return sunHoursCache.get(k);
      const res = DM.computeCumulativeSunHoursCanvas(scene.buildings, extraBlocks, scene.sunPos, seasonDecl[declKey] ?? 0, radiusM, 168);
      if (!extraBlocks) sunHoursCache.set(k, res);
      return res;
    }

    // === BUILD 1:1 MAPTONAP DEEP LAB SHELL ===
    host.innerHTML = `
      <div class="dl-wrap">
        <div class="dl-toolbar">
          <div class="dl-tabs" id="dlTabs">
            ${STUDIES.map(s => `
              <button class="dl-tab ${s.id === activeStudy ? 'active' : ''}" data-study="${s.id}">
                <span class="dl-num">${s.code}</span>
                <span class="dl-lbl">${s.name}</span>
              </button>
            `).join("")}
          </div>

          <div class="dl-tools-right">
            <div class="dl-shape-seg" title="切换圆形 / 方形显示画面">
              <button class="${cropShape === 'circle' ? 'active' : ''}" data-dl-shape="circle">○ 圆形</button>
              <button class="${cropShape === 'square' ? 'active' : ''}" data-dl-shape="square">□ 方形</button>
            </div>
            <div class="dl-shape-seg" title="切换高清底图：纯净矢量 / 中文高清街道详图(商铺市场医院) / 零偏移高清卫星">
              <button class="${baseLayer === 'vector' ? 'active' : ''}" data-dl-base="vector">矢量</button>
              <button class="${baseLayer === 'street' ? 'active' : ''}" data-dl-base="street">🗺️ 街道详图</button>
              <button class="${baseLayer === 'sat' ? 'active' : ''}" data-dl-base="sat">🛰️ 卫星</button>
            </div>
            <button class="mtn-pill-ghost ${grainOn ? 'dl-chip-on' : ''}" id="btnDlGrain">${grainOn ? '噪点：开' : '噪点：关'}</button>
          </div>
        </div>

        <div class="dl-main-grid">
          <div class="dl-stage-col">
            <div class="dl-canvas-card" id="dlCanvasCard">
              <canvas id="dlCanvas" class="dl-canvas"></canvas>
            </div>
            <div class="dl-timeline" id="dlTimeline" style="display:none;"></div>
          </div>

          <aside class="dl-panel" id="dlPanel"></aside>
        </div>
      </div>
    `;

    const cardEl = host.querySelector("#dlCanvasCard");
    const cvs = host.querySelector("#dlCanvas");
    const ctx = cvs.getContext("2d");
    const tlEl = host.querySelector("#dlTimeline");
    const panelEl = host.querySelector("#dlPanel");

    // 2x Retina Offscreen Shadow Scratchpad + Fast 64x64 Outdoor Ground Shadow KPI Sampler
    const shCvs = document.createElement("canvas");
    const shCtx = shCvs.getContext("2d");
    const KPI_N = 64;
    const kpiShCvs = document.createElement("canvas");
    kpiShCvs.width = KPI_N; kpiShCvs.height = KPI_N;
    const kpiShCtx = kpiShCvs.getContext("2d", { willReadFrequently: true });
    const kpiOutdoorMask = new Uint8Array(KPI_N * KPI_N);
    let kpiOutdoorCount = 0;
    (function buildKpiOutdoorMask() {
      kpiShCtx.clearRect(0, 0, KPI_N, KPI_N);
      const m2k = (mx, my) => [(mx / (radiusM * 2) + 0.5) * KPI_N, (my / (radiusM * 2) + 0.5) * KPI_N];
      for (let i = 0; i < scene.buildings.length; i++) {
        const b = scene.buildings[i];
        if (Math.hypot(b.cx, b.cy) > radiusM * 1.15) continue;
        fillPolyHoles(kpiShCtx, b.outer, b.inners, m2k, "#000000", null, 0);
      }
      const bData = kpiShCtx.getImageData(0, 0, KPI_N, KPI_N).data;
      for (let y = 0; y < KPI_N; y++) {
        for (let x = 0; x < KPI_N; x++) {
          const dx = ((x + 0.5) / KPI_N - 0.5) * 2, dy = ((y + 0.5) / KPI_N - 0.5) * 2;
          const idx = y * KPI_N + x;
          if (dx * dx + dy * dy <= 0.98 && bData[idx * 4 + 3] < 40) {
            kpiOutdoorMask[idx] = 1;
            kpiOutdoorCount++;
          }
        }
      }
    })();
    let s01ShadeCacheKey = "";
    let s01LastShadePct = 0;

    function sampleKpiCanvasShadePct() {
      if (!kpiOutdoorCount || !scene.buildings.length) return 0;
      const d = kpiShCtx.getImageData(0, 0, KPI_N, KPI_N).data;
      let shaded = 0;
      for (let i = 0, p = 3; i < kpiOutdoorMask.length; i++, p += 4) {
        if (kpiOutdoorMask[i] && d[p] >= 35) shaded++;
      }
      return Math.min(100, Math.max(0, Math.round((shaded / kpiOutdoorCount) * 100)));
    }

    function getLiveShadeText(sp, fromShCvsGeom = null) {
      if (!sp || sp.altDeg <= 0.5) return "–";
      if (!scene.buildings.length || !s01Layers.shadow) return "0%";
      const key = `${s01Season}|${Math.round(s01Hour * 12)}`;
      if (fromShCvsGeom && key !== s01ShadeCacheKey) {
        kpiShCtx.clearRect(0, 0, KPI_N, KPI_N);
        const sx = (fromShCvsGeom.cx - fromShCvsGeom.mapR) * dpr;
        const sy = (fromShCvsGeom.cy - fromShCvsGeom.mapR) * dpr;
        const sw = fromShCvsGeom.mapR * 2 * dpr;
        kpiShCtx.drawImage(shCvs, sx, sy, sw, sw, 0, 0, KPI_N, KPI_N);
        s01LastShadePct = sampleKpiCanvasShadePct();
        s01ShadeCacheKey = key;
      } else if (key !== s01ShadeCacheKey) {
        kpiShCtx.clearRect(0, 0, KPI_N, KPI_N);
        kpiShCtx.fillStyle = "#141e33";
        const m2k = (mx, my) => [(mx / (radiusM * 2) + 0.5) * KPI_N, (my / (radiusM * 2) + 0.5) * KPI_N];
        for (let i = 0; i < scene.buildings.length; i++) {
          const b = scene.buildings[i];
          if (b._demolished || Math.hypot(b.cx, b.cy) > radiusM * 1.15) continue;
          DM.drawAttachedBuildingShadow(kpiShCtx, b.outer, b.height || 18, sp, m2k, 165);
        }
        kpiShCtx.save();
        kpiShCtx.globalCompositeOperation = "destination-out";
        for (let i = 0; i < scene.buildings.length; i++) {
          const b = scene.buildings[i];
          if (b._demolished || Math.hypot(b.cx, b.cy) > radiusM * 1.15) continue;
          fillPolyHoles(kpiShCtx, b.outer, b.inners, m2k, "#000000", null, 0);
        }
        kpiShCtx.restore();
        kpiShCtx.globalCompositeOperation = "source-over";
        s01LastShadePct = sampleKpiCanvasShadePct();
        s01ShadeCacheKey = key;
      }
      return `${s01LastShadePct}%`;
    }

    const coralHatch = createDelicateCoralHatch(ctx);
    const grainPat = createGrainPattern(ctx);

    function getGeom(viewRadiusOverride = null) {
      const w = cssW, h = cssH;
      const pad = 20;
      const side = Math.min(w, h) - pad * 2;
      const cx = w / 2, cy = h / 2;
      const mapR = side / 2;
      const curRadM = viewRadiusOverride || radiusM;
      const pxPerM = mapR / curRadM;
      return {
        w, h, cx, cy, mapR, pxPerM, curRadM,
        m2c: (mx, my) => [cx + mx * pxPerM, cy + my * pxPerM],
        c2m: (px, py) => [(px - cx) / pxPerM, (py - cy) / pxPerM]
      };
    }

    function clampPillInsideStage(g, px, py, padPx = 42) {
      if (cropShape === "square") {
        const lim = Math.max(20, g.mapR - padPx);
        return [
          Math.max(g.cx - lim, Math.min(g.cx + lim, px)),
          Math.max(g.cy - lim, Math.min(g.cy + lim, py))
        ];
      }
      const dx = px - g.cx, dy = py - g.cy;
      const maxR = Math.max(24, g.mapR - padPx);
      const d = Math.hypot(dx, dy);
      if (d > maxR && d > 1e-4) {
        return [g.cx + (dx / d) * maxR, g.cy + (dy / d) * maxR];
      }
      return [px, py];
    }

    function traceRing(c, pts, m2c) {
      if (!pts || pts.length < 3) return;
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = m2c(pts[i][0], pts[i][1]);
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.closePath();
    }

    function fillPolyHoles(c, outer, inners, m2c, fill, stroke = null, lw = 0.45) {
      if (!outer || outer.length < 3) return;
      c.beginPath();
      traceRing(c, outer, m2c);
      if (inners && inners.length) for (const h of inners) traceRing(c, h, m2c);
      if (fill) { c.fillStyle = fill; c.fill("evenodd"); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    }

    function beginStage(g, bgCol = "#FFFFFF", groundCol = "#FFFFFF", nightVeilAlpha = 0) {
      ctx.fillStyle = bgCol;
      ctx.fillRect(0, 0, g.w, g.h);

      ctx.save();
      ctx.beginPath();
      if (cropShape === "square") ctx.rect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
      else ctx.arc(g.cx, g.cy, g.mapR, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = groundCol;
      ctx.fillRect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);

      if (baseLayer === "sat" && satImg) {
        const satHalfPx = (scene.googleRasterRadiusM || radiusM) * g.pxPerM;
        ctx.save();
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        ctx.globalAlpha = 0.86;
        ctx.drawImage(satImg, g.cx - satHalfPx, g.cy - satHalfPx, satHalfPx * 2, satHalfPx * 2);
        ctx.restore();
      } else if (baseLayer === "street" && streetImg) {
        // 0.0m GCJ-02-Aligned HD Chinese Street/POI Map (displays every shop, wet market, hospital & compound name edge-to-edge!)
        const stHalfPx = (scene.googleRasterRadiusM || radiusM) * g.pxPerM;
        ctx.save();
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        ctx.globalAlpha = 0.94;
        ctx.drawImage(streetImg, g.cx - stHalfPx, g.cy - stHalfPx, stHalfPx * 2, stHalfPx * 2);
        ctx.restore();
      }
      if (nightVeilAlpha > 0.01 && (baseLayer === "sat" || baseLayer === "street")) {
        ctx.save();
        ctx.fillStyle = `rgba(14, 17, 24, ${Math.min(0.88, nightVeilAlpha).toFixed(3)})`;
        ctx.fillRect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
        ctx.restore();
      }
    }

    function endStage(g, titleMain, titleSub, opts = {}) {
      const {
        legendBarFn = null,
        textMain = "#18181b", textSub = "#52525b",
        haloCol = "rgba(255,255,255,0.92)",
        frameStroke = cropShape === "square" ? "rgba(0,0,0,0.16)" : "rgba(0,0,0,0.22)"
      } = typeof opts === "function" ? { legendBarFn: opts } : opts;

      if (grainOn) {
        ctx.save();
        ctx.fillStyle = grainPat;
        ctx.fillRect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
        ctx.restore();
      }
      ctx.restore();

      // Subtle Dashed Circle or Crisp Square Frame
      ctx.save();
      ctx.beginPath();
      if (cropShape === "square") {
        ctx.rect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
        ctx.strokeStyle = frameStroke; ctx.lineWidth = 1;
      } else {
        ctx.arc(g.cx, g.cy, g.mapR, 0, Math.PI * 2);
        ctx.strokeStyle = frameStroke; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      }
      ctx.stroke();
      ctx.restore();

      // Top-left Crisp MapToNap Overlay Typography
      if (titleMain) haloText(ctx, titleMain, 24, 42, "800 31px Inter, 'Noto Sans SC', sans-serif", textMain, "left", haloCol);
      if (titleSub) {
        if (titleSub.redPill) haloText(ctx, titleSub.text, 24, 63, "800 11px 'JetBrains Mono', Inter, sans-serif", "#e53935", "left", haloCol);
        else haloText(ctx, titleSub, 24, 64, "600 12.5px Inter, 'Noto Sans SC', sans-serif", textSub, "left", haloCol);
      }

      // Minimalist North Arrow
      const nx = g.w - 28, ny = 32;
      ctx.save();
      ctx.strokeStyle = textMain; ctx.fillStyle = textMain; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(nx, ny + 9); ctx.lineTo(nx, ny - 9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(nx, ny - 13); ctx.lineTo(nx + 3.2, ny - 4.5); ctx.lineTo(nx, ny - 7); ctx.lineTo(nx - 3.2, ny - 4.5); ctx.closePath(); ctx.fill();
      ctx.font = "700 10px Inter, sans-serif"; ctx.textAlign = "center"; ctx.fillText("N", nx, ny + 20);
      ctx.restore();

      if (legendBarFn) legendBarFn();

      ctx.save();
      ctx.font = "500 9.5px Inter, 'JetBrains Mono', sans-serif";
      ctx.fillStyle = textSub; ctx.globalAlpha = 0.78;
      ctx.textAlign = "right";
      ctx.fillText(`LandNap Deep Analysis · R ${Math.round(g.curRadM)} m · © OpenStreetMap · Google Maps`, g.w - 20, g.h - 9);
      ctx.restore();
    }

    function drawStandardContext(g, opts = {}) {
      const {
        waterCol = "#8da6c2", parkCol = "#9ab88a", roadCol = "#dfe2e6",
        bldgFill = "#5f5f5f", bldgStroke = "#787878", bldgLw = 0.4,
        drawBldgs = true, bldgOverrideFn = null, roadWidthScale = 1.0
      } = opts;
      const clipR = g.curRadM * 1.18;
      // When viewing 0.0m-aligned HD Street Map (shops/markets/hospitals) or HD Satellite, let raster water/parks/streets shine through cleanly!
      if (baseLayer === "vector") {
        for (const pb of parkBounds) {
          if (pb.maxX < -clipR || pb.minX > clipR || pb.maxY < -clipR || pb.minY > clipR) continue;
          fillPolyHoles(ctx, pb.p.outer, pb.p.inners, g.m2c, parkCol);
        }
        for (const w of scene.waterPolys) fillPolyHoles(ctx, w.outer, w.inners, g.m2c, waterCol);
        for (const ww of scene.waterways) {
          ctx.beginPath();
          ww.pts.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          ctx.strokeStyle = waterCol; ctx.lineWidth = Math.max(2.2, 8.5 * g.pxPerM); ctx.lineCap = "round"; ctx.stroke();
        }
        if (roadCol) {
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const r of scene.roads) {
            ctx.beginPath();
            r.pts.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
            ctx.strokeStyle = roadCol; ctx.lineWidth = (r.rank <= 2 ? 1.8 : 0.78) * roadWidthScale; ctx.stroke();
          }
        }
      }
      if (drawBldgs) {
        const effFill = baseLayer === "vector" ? bldgFill : "rgba(66, 70, 80, 0.40)";
        const effStroke = baseLayer === "vector" ? bldgStroke : "rgba(38, 42, 52, 0.62)";
        for (let i = 0; i < scene.buildings.length; i++) {
          const b = scene.buildings[i];
          if (Math.hypot(b.cx, b.cy) > clipR) continue;
          if (bldgOverrideFn) {
            const ov = bldgOverrideFn(b, i);
            if (ov === false) continue;
            fillPolyHoles(ctx, b.outer, b.inners, g.m2c, ov.fill || effFill, ov.stroke || effStroke, ov.lw || bldgLw);
          } else {
            fillPolyHoles(ctx, b.outer, b.inners, g.m2c, effFill, effStroke, bldgLw);
          }
        }
      }
    }

    function compositeAttachedShadows(g, buildingsList, sp, alpha = 0.36) {
      if (!sp || sp.altDeg <= 0.8) return;
      const pw = Math.round(g.w * dpr), ph = Math.round(g.h * dpr);
      if (shCvs.width !== pw || shCvs.height !== ph) { shCvs.width = pw; shCvs.height = ph; }
      shCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      shCtx.globalCompositeOperation = "source-over";
      shCtx.clearRect(0, 0, g.w, g.h);
      shCtx.fillStyle = "#141e33";
      const clipR = g.curRadM * 1.15;
      for (let i = 0; i < buildingsList.length; i++) {
        const b = buildingsList[i];
        if (b._demolished || (b.cx !== undefined && Math.hypot(b.cx, b.cy) > clipR)) continue;
        DM.drawAttachedBuildingShadow(shCtx, b.outer, b.height || 18, sp, g.m2c, 165);
      }
      // Subtract building footprints (outer + inner courtyards via evenodd) so shadows NEVER bleed inside translucent roofs!
      shCtx.save();
      shCtx.globalCompositeOperation = "destination-out";
      for (let i = 0; i < buildingsList.length; i++) {
        const b = buildingsList[i];
        if (b._demolished || (b.cx !== undefined && Math.hypot(b.cx, b.cy) > clipR)) continue;
        fillPolyHoles(shCtx, b.outer, b.inners, g.m2c, "#000000", null, 0);
      }
      shCtx.restore();
      shCtx.globalCompositeOperation = "source-over";

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(shCvs, 0, 0, g.w, g.h);
      ctx.restore();
    }

    // ========================================================================
    // MAIN 2x RETINA HD DRAW DISPATCHER (ALL 8 STUDIES — 1:1 MAPTONAP FIDELITY)
    // ========================================================================
    function draw() {
      if (!cvs || !cvs.isConnected) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // ----------------------------------------------------------------------
      // STUDY 01: 场地的一天 (Day -> Dusk -> Blue-Hour -> Glowing Night + Sun-Hours!)
      // ----------------------------------------------------------------------
      if (activeStudy === "day") {
        const g = getGeom();
        const decl = seasonDecl[s01Season];
        if (s01Mode === "sunhours") {
          const sh = getSunHoursFor(s01Season);
          beginStage(g);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(sh.canvas, g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
          drawStandardContext(g, { waterCol: "rgba(141,166,194,0.88)", parkCol: "rgba(154,184,138,0.22)", roadCol: "rgba(255,255,255,0.42)", bldgFill: "#646464", bldgStroke: "#8c8c8c" });
          endStage(g, "全天日照时长", `${seasonLabel[s01Season]} · 白昼 ${sh.daylightHrs} h · ${cityName}`, () => {
            const bx = 24, by = g.h - 22, bw = 196;
            ctx.save();
            ctx.fillStyle = "rgba(255,255,255,0.92)";
            ctx.beginPath(); ctx.roundRect(bx - 8, by - 17, bw + 16, 26, 8); ctx.fill();
            const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0);
            gr.addColorStop(0, "#2a3654"); gr.addColorStop(0.35, "#6c7da1"); gr.addColorStop(0.7, "#cfd2cc"); gr.addColorStop(1, "#f6e8bc");
            ctx.fillStyle = gr; ctx.fillRect(bx, by, bw, 5);
            ctx.font = "600 9.5px 'JetBrains Mono', monospace"; ctx.fillStyle = "#18181b"; ctx.textAlign = "left";
            [0, 2, 4, 6, 8].forEach((h, i) => ctx.fillText(h + " h", bx + (i / 4) * (bw - 18), by - 5));
            ctx.restore();
          });
        } else {
          const sp = scene.sunPos(decl, s01Hour);
          const th = getDayNightTheme(sp.altDeg);
          beginStage(g, th.bg, th.ground, th.isDark ? 0.80 * th.nightGlow : 0);

          // Parks, Water, Base Roads (translucent when HD Street/Satellite basemap is active so Chinese labels shine through!)
          if (baseLayer === "vector") {
            drawStandardContext(g, {
              waterCol: th.water, parkCol: th.park,
              roadCol: th.nightGlow > 0.25 ? th.road : (s01Layers.heat && sp.altDeg > 4 ? "rgba(232,165,115,0.42)" : th.road),
              drawBldgs: false
            });
          }

          // Warm Illuminated Arterial Streetlights at Dusk & Night (Exact MapToNap Amber Glow!)
          if (th.nightGlow > 0.14) {
            const lateDim = (s01Hour >= 1 && s01Hour < 5.5) ? 0.52 : 1.0;
            const gA = th.nightGlow * lateDim;
            ctx.save();
            ctx.lineCap = "round"; ctx.lineJoin = "round";
            for (const r of scene.roads) {
              if (r.rank > 3) continue;
              ctx.beginPath();
              r.pts.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
              // Soft outer warm streetlight glow
              ctx.strokeStyle = `rgba(225, 148, 56, ${(r.rank <= 2 ? 0.28 : 0.12) * gA})`;
              ctx.lineWidth = r.rank <= 2 ? 5.2 : 2.4;
              ctx.stroke();
              // Crisp golden streetlight spine
              ctx.strokeStyle = `rgba(236, 174, 88, ${(r.rank <= 2 ? 0.72 : 0.36) * gA})`;
              ctx.lineWidth = r.rank <= 2 ? 1.25 : 0.65;
              ctx.stroke();
            }
            ctx.restore();
          }

          // Crisp Bold Architectural Attached Swept-Volume Shadows (Clearly Visible in BOTH China & Europe!)
          if (s01Layers.shadow && sp.altDeg > 0.8) {
            const shFade = Math.min(1, (sp.altDeg - 0.8) / 5.0);
            const shAlpha = (baseLayer === "vector" ? (sp.altDeg > 28 ? 0.40 : 0.45) : 0.48) * shFade;
            compositeAttachedShadows(g, scene.buildings, sp, shAlpha);
            getLiveShadeText(sp, g);
          }

          // Buildings cleanly ABOVE shadows & street base (translucent fill + crisp roof outline in HD Street mode so Chinese shop/hospital labels shine through!)
          const bFill = baseLayer === "street" && !th.isDark ? "rgba(72, 78, 92, 0.22)" : baseLayer === "sat" && !th.isDark ? "rgba(76, 80, 90, 0.42)" : th.bldg;
          const bStroke = baseLayer === "street" && !th.isDark ? "rgba(36, 42, 54, 0.65)" : th.bldgStroke;
          const bLw = baseLayer === "street" && !th.isDark ? 0.68 : 0.45;
          for (const b of scene.buildings) {
            if (Math.hypot(b.cx, b.cy) > g.curRadM * 1.1) continue;
            fillPolyHoles(ctx, b.outer, b.inners, g.m2c, bFill, bStroke, bLw);
          }

          // Active Open Venues (Day = 7 Category Dots; Dusk/Night = Refined Pinpoint Golden Lantern Halos Matching MapToNap!)
          if (s01Layers.places) {
            const hrEff = s01Hour < 3 ? s01Hour + 24 : s01Hour;
            if (th.nightGlow > 0.32) {
              // Delicate soft amber halos (NO blown-out white clouds — exact MapToNap 17:08 & 22:29 sparkle!)
              ctx.save();
              ctx.globalCompositeOperation = "screen";
              for (const v of venues) {
                const isOpen = (s01Hour >= v.cat.open[0] && s01Hour <= v.cat.open[1]) || (hrEff >= v.cat.open[0] && hrEff <= v.cat.open[1]);
                if (!isOpen) continue;
                const [px, py] = g.m2c(v.x, v.y);
                const rGlow = 4.6 + th.nightGlow * 3.0;
                const gr = ctx.createRadialGradient(px, py, 0.3, px, py, rGlow);
                gr.addColorStop(0, `rgba(255, 236, 188, ${0.55 * th.nightGlow})`);
                gr.addColorStop(0.4, `rgba(240, 180, 92, ${0.22 * th.nightGlow})`);
                gr.addColorStop(1, "rgba(240, 170, 80, 0)");
                ctx.fillStyle = gr;
                ctx.beginPath(); ctx.arc(px, py, rGlow, 0, Math.PI * 2); ctx.fill();
              }
              ctx.restore();
              // Crisp warm-cream pinpoint venue lights
              for (const v of venues) {
                const isOpen = (s01Hour >= v.cat.open[0] && s01Hour <= v.cat.open[1]) || (hrEff >= v.cat.open[0] && hrEff <= v.cat.open[1]);
                if (!isOpen) continue;
                const [px, py] = g.m2c(v.x, v.y);
                ctx.beginPath(); ctx.arc(px, py, 1.15, 0, Math.PI * 2);
                ctx.fillStyle = "#fff3d2"; ctx.fill();
              }
            } else {
              for (const v of venues) {
                const isOpen = (s01Hour >= v.cat.open[0] && s01Hour <= v.cat.open[1]) || (hrEff >= v.cat.open[0] && hrEff <= v.cat.open[1]);
                if (!isOpen) continue;
                const [px, py] = g.m2c(v.x, v.y);
                ctx.beginPath(); ctx.arc(px, py, 2.1, 0, Math.PI * 2);
                ctx.fillStyle = v.cat.col; ctx.fill();
              }
            }
          }

          // Pulsing Concentric Transit Rings (Glowing Red & Cyan-Blue at Night!)
          if (s01Layers.transit) {
            const pulseT = (s01Hour * 4) % 1;
            transitStops.forEach((st, idx) => {
              const [px, py] = g.m2c(st.x, st.y);
              const col = idx % 2 === 0 ? "#e5534b" : "#4ba3d9";
              const pr = 3.5 + ((pulseT + idx * 0.13) % 1) * 10;
              ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2);
              ctx.strokeStyle = col; ctx.globalAlpha = 0.55 * (1 - pr / 14); ctx.lineWidth = 1.1; ctx.stroke();
              ctx.globalAlpha = 1;
              ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2);
              ctx.fillStyle = col; ctx.fill();
              ctx.strokeStyle = th.isDark ? "#0e1118" : "#ffffff"; ctx.lineWidth = 0.9; ctx.stroke();
            });
          }

          endStage(g, fmtHHMM(s01Hour), `${seasonLabel[s01Season]} · ${s01Weekday} · ${cityName}`, {
            textMain: th.textMain, textSub: th.textSub, haloCol: th.halo, frameStroke: th.frameStroke
          });
        }
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 02: 步行脉冲 (Dynamic Auto-Scale + Graded Terracotta + Stop & Hold!)
      // ----------------------------------------------------------------------
      if (activeStudy === "walk") {
        if (!s02GraphRes) recomputeWalkPulse();
        const viewRadM = s02ViewMode === "siteheat" ? radiusM : getWalkViewRadiusM();
        const g = getGeom(viewRadM);
        const currDistM = s02CurrMin * s02Pace;

        beginStage(g);

        if (s02ViewMode === "siteheat") {
          ensureWalkSiteHeat();
          drawStandardContext(g, { waterCol: "#8da6c2", parkCol: "#9ab88a", roadCol: "#e3e5e8", bldgFill: "#686868", bldgStroke: "#868686" });
          ctx.save(); ctx.imageSmoothingEnabled = true;
          ctx.drawImage(s02HeatCanvas, g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
          ctx.restore();
          endStage(g, "整片场地可达热图", `综合街道密度、商业场所与轨交枢纽的 10 分钟步行可达指数 · ${cityName}`);
          return;
        }

        // Base map with clean architectural fabric (auto-scaled to frame 5/10/15m reach cleanly!)
        drawStandardContext(g, { waterCol: "#8da6c2", parkCol: "#9ab88a", roadCol: "#e6e8ec", bldgFill: "#636363", bldgStroke: "#7f7f7f", bldgLw: 0.35 });

        const snNd = roadGraph.nodes[s02GraphRes.startNode];
        const hOx = snNd ? snNd.x : s02Ox, hOy = snNd ? snNd.y : s02Oy;

        // 1. Delicate Organic Non-Circular Reached Boundary Wash (Warm Apricot-Peach Matching MapToNap!)
        const hullPts = DM.buildNetworkIsochroneHull(roadGraph, s02GraphRes.dist, hOx, hOy, currDistM, 80);
        if (hullPts.length >= 3) {
          ctx.save();
          ctx.beginPath();
          hullPts.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          ctx.closePath();
          ctx.fillStyle = "rgba(224, 134, 96, 0.21)";
          ctx.fill();
          ctx.strokeStyle = "rgba(158, 52, 34, 0.72)";
          ctx.lineWidth = 1.15;
          ctx.stroke();
          ctx.restore();
        }

        // 2. Exact UN-SNAPPED Distance-Graded Terracotta Street Network! (0.00px exact street alignment!)
        ctx.save();
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        const fullLimM = Math.max(1, s02LimitMin * s02Pace);
        for (const e of roadGraph.edges) {
          if (e.isStitch) continue;
          const da = s02GraphRes.dist[e.a], db = s02GraphRes.dist[e.b];
          const dMin = Math.min(da, db);
          if (dMin > currDistM) continue;
          // Use EXACT un-snapped original polyline coords (e.x0, e.y0) -> (e.x1, e.y1)!
          const fromX = da <= db ? e.x0 : e.x1, fromY = da <= db ? e.y0 : e.y1;
          const toX = da <= db ? e.x1 : e.x0, toY = da <= db ? e.y1 : e.y0;
          const fracEdge = Math.min(1, (currDistM - dMin) / Math.max(1, e.len));
          const [x0, y0] = g.m2c(fromX, fromY);
          const [x1, y1] = g.m2c(fromX + (toX - fromX) * fracEdge, fromY + (toY - fromY) * fracEdge);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          ctx.strokeStyle = walkPulseColor(dMin / fullLimM);
          ctx.lineWidth = e.rank <= 2 ? 2.1 : 1.05;
          ctx.stroke();
        }
        ctx.restore();

        // 3. Crisp White-Haloed Stepped Isochrone Contours + Pill Labels (2.5 分钟, 5 分钟, 7.5 分钟, 10 分钟!)
        const contourSteps = s02LimitMin === 5 ? [2.5, 5] : s02LimitMin === 10 ? [2.5, 5, 7.5, 10] : [5, 10, 15];
        for (const mStep of contourSteps) {
          if (s02CurrMin < mStep - 0.05) continue;
          const subHull = DM.buildNetworkIsochroneHull(roadGraph, s02GraphRes.dist, hOx, hOy, mStep * s02Pace, 72);
          if (subHull.length >= 3) {
            ctx.save();
            ctx.beginPath();
            subHull.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
            ctx.closePath();
            ctx.strokeStyle = "rgba(255,255,255,0.88)"; ctx.lineWidth = 2.0; ctx.stroke();
            ctx.strokeStyle = "rgba(148, 42, 28, 0.58)"; ctx.lineWidth = 0.85; ctx.stroke();
            ctx.restore();
            // Place crisp contour minute label at top-north vertex (clamped inside map circle/square)
            let bestPt = subHull[0];
            for (const p of subHull) if (p[1] < bestPt[1]) bestPt = p;
            const [lx, ly] = g.m2c(bestPt[0], bestPt[1]);
            const [lxC, lyC] = clampPillInsideStage(g, lx, ly, 42);
            pillBadge(ctx, `${mStep} 分钟`, lxC, lyC, "rgba(255,255,255,0.94)", "#7c2d12", "rgba(156,45,31,0.35)", "700 9.5px Inter, sans-serif");
          }
        }

        // 4. Reached Transit White Dots & Crisp Labels
        const shownLabels = [];
        for (const st of s02GraphRes.stopArr.slice(0, 8)) {
          if (st.min > s02CurrMin) continue;
          const [px, py] = g.m2c(st.x, st.y);
          ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.strokeStyle = "#18181b"; ctx.lineWidth = 1.4; ctx.stroke();
          if (shownLabels.every(q => Math.hypot(q[0] - px, q[1] - py) > 64)) {
            shownLabels.push([px, py]);
            pillBadge(ctx, `${st.name.slice(0, 14)} · ${Math.max(1, Math.round(st.min))} 分钟`, px + 40, py - 12);
          }
        }

        // Origin Red Dot
        const [ox, oy] = g.m2c(s02Ox, s02Oy);
        ctx.beginPath(); ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#e53935"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2; ctx.stroke();

        const minDisp = s02Finished ? `${s02LimitMin}'` : `${s02CurrMin.toFixed(1)}'`;
        endStage(g, minDisp, `从红点出发步行 · ${Math.round(currDistM)} m（底图已自动适配 R ${viewRadM} m）`, () => {
          // Exact MapToNap bottom-left terracotta gradient scale bar
          const bx = 24, by = g.h - 22, bw = 138;
          ctx.save();
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.beginPath(); ctx.roundRect(bx - 7, by - 16, bw + 14, 24, 7); ctx.fill();
          const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0);
          gr.addColorStop(0, "#982a1c"); gr.addColorStop(0.5, "#ca5638"); gr.addColorStop(1, "#e89872");
          ctx.fillStyle = gr; ctx.fillRect(bx, by, bw, 4);
          ctx.font = "600 9.5px 'JetBrains Mono', sans-serif"; ctx.fillStyle = "#27272a"; ctx.textAlign = "left";
          ctx.fillText("0", bx, by - 4);
          ctx.textAlign = "right"; ctx.fillText(`${s02LimitMin} 分钟`, bx + bw, by - 4);
          ctx.restore();
        });
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 03: 视域雷达 (Soft Radial-Fade Coral Hatch + Luminous Observer Halo + VGA!)
      // ----------------------------------------------------------------------
      if (activeStudy === "see") {
        const g = getGeom();
        if (!s03Iso) triggerIsovist(s03Ox, s03Oy, false);
        beginStage(g);

        if (s03View === "vga" && s03Vga) {
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(s03Vga.canvas, g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
          drawStandardContext(g, { waterCol: "rgba(141,166,194,0.22)", parkCol: "rgba(154,184,138,0.22)", roadCol: "rgba(255,255,255,0.28)", bldgFill: "#686868", bldgStroke: "#8a8a8a" });
          const [bx, by] = g.m2c(s03Vga.bestX, s03Vga.bestY);
          ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
          ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
          endStage(g, "整片场地的视域", `颜色越深，从这里能看到的地面越多 · 圆圈：最开阔的点 (${s03Vga.maxHa} ha)`);
          return;
        }

        drawStandardContext(g, { waterCol: "#8da6c2", parkCol: "#9ab88a", roadCol: "#e6e8ec", bldgFill: "#5f5f5f", bldgStroke: "#7a7a7a", bldgLw: 0.35 });

        const [ox, oy] = g.m2c(s03Ox, s03Oy);
        const poly = s03Iso.poly;
        const revealedN = Math.max(3, Math.floor(poly.length * Math.min(1, s03Sweep)));

        // Soft Natural Radial-Fading Coral Wash + Ultra-Delicate Hatch (ZERO harsh blocky outline!)
        ctx.save();
        ctx.beginPath();
        if (s03Sweep < 0.999) {
          ctx.moveTo(ox, oy);
          for (let i = 0; i < revealedN; i++) { const [x, y] = g.m2c(poly[i][0], poly[i][1]); ctx.lineTo(x, y); }
          ctx.closePath();
        } else {
          for (let i = 0; i < poly.length; i++) { const [x, y] = g.m2c(poly[i][0], poly[i][1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.closePath();
        }
        const maxSightPx = Math.max(120, Math.min(g.mapR * 0.98, s03Iso.maxSightM * g.pxPerM));
        const radWash = ctx.createRadialGradient(ox, oy, 4, ox, oy, maxSightPx);
        radWash.addColorStop(0.0, "rgba(214, 72, 62, 0.30)");
        radWash.addColorStop(0.32, "rgba(222, 92, 82, 0.16)");
        radWash.addColorStop(0.72, "rgba(230, 122, 112, 0.08)");
        radWash.addColorStop(1.0, "rgba(235, 145, 135, 0.02)");
        ctx.fillStyle = radWash;
        ctx.fill();

        // Delicate 45° fine diagonal hatch clipped inside viewshed with natural opacity
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = 0.82;
        ctx.fillStyle = coralHatch;
        ctx.fillRect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
        // Subtle radial white mist feather at far tips so hatching gently fades out instead of stopping abruptly
        const fadeOut = ctx.createRadialGradient(ox, oy, maxSightPx * 0.45, ox, oy, maxSightPx * 1.02);
        fadeOut.addColorStop(0, "rgba(255,255,255,0)");
        fadeOut.addColorStop(1, "rgba(255,255,255,0.42)");
        ctx.fillStyle = fadeOut;
        ctx.fillRect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
        ctx.restore();

        // Whisper-soft outer sightline hairline (NO harsh thick solid border!)
        ctx.strokeStyle = "rgba(214, 72, 62, 0.28)";
        ctx.lineWidth = 0.72;
        ctx.stroke();
        ctx.restore();

        // Active Rotating Radar Sweep Beam while scanning (0 -> 360°)
        if (s03Sweep < 0.995) {
          const tip = poly[Math.min(poly.length - 1, revealedN - 1)];
          const [tx, ty] = g.m2c(tip[0], tip[1]);
          ctx.save();
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, ty);
          ctx.strokeStyle = "rgba(229, 57, 53, 0.85)"; ctx.lineWidth = 1.8; ctx.stroke();
          const ang = Math.atan2(ty - oy, tx - ox);
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, g.mapR * 0.85, ang - 0.35, ang); ctx.closePath();
          ctx.fillStyle = "rgba(229, 57, 53, 0.12)"; ctx.fill();
          ctx.restore();
        }

        // Refined Architectural Visible Building Facades (Subtle outer glow + crisp 1.6px crimson line!)
        ctx.save();
        ctx.lineCap = "round";
        for (const [p0, p1] of s03Iso.facades) {
          if (s03Sweep < 0.995) {
            const ang = ((Math.atan2((p0[1] + p1[1]) / 2 - s03Oy, (p0[0] + p1[0]) / 2 - s03Ox) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
            if (ang > s03Sweep) continue;
          }
          const [x0, y0] = g.m2c(p0[0], p0[1]), [x1, y1] = g.m2c(p1[0], p1[1]);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          ctx.strokeStyle = "rgba(218, 56, 48, 0.22)"; ctx.lineWidth = 4.2; ctx.stroke();
          ctx.strokeStyle = "#c9342c"; ctx.lineWidth = 1.65; ctx.stroke();
        }
        ctx.restore();

        // Delicate Visible Places Dots
        for (const vp of s03Iso.visiblePlaces.slice(0, 35)) {
          const [vx, vy] = g.m2c(vp.x, vp.y);
          ctx.beginPath(); ctx.arc(vx, vy, 2.8, 0, Math.PI * 2);
          ctx.fillStyle = "#d9382e"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.0; ctx.stroke();
        }

        // Exact MapToNap Luminous Multi-Layer Red Halo around Observer Dot!
        const obsGlow = ctx.createRadialGradient(ox, oy, 2, ox, oy, 38);
        obsGlow.addColorStop(0.0, "rgba(229, 57, 53, 0.46)");
        obsGlow.addColorStop(0.38, "rgba(229, 57, 53, 0.16)");
        obsGlow.addColorStop(1.0, "rgba(229, 57, 53, 0.0)");
        ctx.fillStyle = obsGlow;
        ctx.beginPath(); ctx.arc(ox, oy, 38, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ox, oy, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = "#e53935"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2; ctx.stroke();

        endStage(g, "站在这里看得见什么", `${s03Iso.areaHa} ha · 可见地面 · ${s03Iso.visibleBldgIds.length} 栋可见建筑 · ${s03Iso.visiblePlaces.length} 处可见场所`);
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 04: 方案影响 (Plum Sun Loss Fan + Swipe Curtain + View Envelope)
      // ----------------------------------------------------------------------
      if (activeStudy === "impact") {
        const g = getGeom();
        const extraB = s04Blocks.map(blk => ({ outer: getBlockOuter(blk), inners: [], height: blk.floors * 3.2 }));
        const decl = seasonDecl[s04Day];

        if (s04Layer === "sun" && s04SunView === "swipe") {
          const beforeSh = getSunHoursFor(s04Day, null);
          const afterSh = getSunHoursFor(s04Day, extraB);
          const spX = g.cx - g.mapR + s04SwipeX * g.mapR * 2;
          beginStage(g);
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, spX, g.h); ctx.clip();
          ctx.drawImage(beforeSh.canvas, g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
          ctx.restore();
          ctx.save(); ctx.beginPath(); ctx.rect(spX, 0, g.w - spX, g.h); ctx.clip();
          ctx.drawImage(afterSh.canvas, g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
          ctx.restore();
          drawStandardContext(g, { waterCol: "rgba(141,166,194,0.88)", parkCol: "rgba(154,184,138,0.22)", roadCol: "rgba(255,255,255,0.4)", bldgFill: "#646464", bldgStroke: "#8a8a8a" });
          drawImpactBlocks(g);
          ctx.beginPath(); ctx.moveTo(spX, g.cy - g.mapR); ctx.lineTo(spX, g.cy + g.mapR);
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2; ctx.stroke();
          ctx.beginPath(); ctx.arc(spX, g.cy, 14, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
          ctx.strokeStyle = "#52525b"; ctx.lineWidth = 1.3; ctx.stroke();
          ctx.fillStyle = "#18181b"; ctx.font = "700 10.5px sans-serif"; ctx.textAlign = "center"; ctx.fillText("⟨ ⟩", spX, g.cy + 4);
          pillBadge(ctx, "现状", spX - 40, g.cy - g.mapR * 0.55, "#ffffff", "#18181b");
          pillBadge(ctx, "建成后", spX + 44, g.cy - g.mapR * 0.55, "#18181b", "#ffffff");
          endStage(g, "方案影响 · 少了多少日照", `现状 | 建成后 · ${seasonLabel[s04Day]}`);
          return;
        }

        beginStage(g);
        drawStandardContext(g, { waterCol: "#8da6c2", parkCol: "#9ab88a", roadCol: "#e6e8ec", bldgFill: "#5f5f5f", bldgStroke: "#7a7a7a", bldgLw: 0.35 });

        if (s04Layer === "sun") {
          for (const hr of [8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 14.5, 15.5, 16.5]) {
            const sp = scene.sunPos(decl, hr);
            if (sp.altDeg <= 3) continue;
            ctx.save(); ctx.fillStyle = "rgba(148, 52, 98, 0.22)";
            for (const b of extraB) DM.drawAttachedBuildingShadow(ctx, b.outer, Math.max(26, b.height) * 1.45, sp, g.m2c, 220);
            ctx.restore();
          }
          const b0 = s04Blocks[s04SelIdx] || s04Blocks[0];
          if (b0) {
            for (const hr of [9, 12, 15]) {
              const sp = scene.sunPos(decl, hr);
              if (sp.altDeg <= 3) continue;
              const shL = Math.min(185, (Math.max(26, b0.floors * 3.2) * 1.45) / Math.tan((Math.max(8, sp.altDeg) * Math.PI) / 180));
              const opp = (((sp.azDeg + 180) % 360) * Math.PI) / 180;
              const [x0, y0] = g.m2c(b0.cx, b0.cy), [x1, y1] = g.m2c(b0.cx + Math.sin(opp) * shL, b0.cy - Math.cos(opp) * shL);
              ctx.save(); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
              ctx.strokeStyle = "rgba(112, 32, 72, 0.65)"; ctx.lineWidth = 1.0; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.restore();
              pillBadge(ctx, fmtHHMM(hr), x1, y1 - 8, "#ffffff", "#18181b", "rgba(112,32,72,0.45)");
            }
          }
        } else if (s04Layer === "view") {
          const b0 = s04Blocks[s04SelIdx] || s04Blocks[0];
          if (b0) {
            const padW = (b0.w || 60) * 0.65 + 14, padD = (b0.d || 34) * 0.65 + 14;
            const filteredBounds = bldgBounds.filter(bb =>
              bb.maxX < b0.cx - padW || bb.minX > b0.cx + padW || bb.maxY < b0.cy - padD || bb.minY > b0.cy + padD
            );
            const visIso = DM.computeIsovist1080(b0.cx, b0.cy, filteredBounds, [], [], 290, 240);
            const [bx, by] = g.m2c(b0.cx, b0.cy);
            const radG = ctx.createRadialGradient(bx, by, 10, bx, by, 280 * g.pxPerM);
            radG.addColorStop(0, "rgba(168, 60, 105, 0.44)");
            radG.addColorStop(0.55, "rgba(186, 98, 134, 0.20)");
            radG.addColorStop(1, "rgba(186, 98, 134, 0.0)");
            ctx.save(); ctx.beginPath();
            visIso.poly.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
            ctx.closePath(); ctx.fillStyle = radG; ctx.fill();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.8; ctx.stroke();
            ctx.strokeStyle = "#27272a"; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]); ctx.stroke();
            ctx.restore();
            let farPt = visIso.poly[0], farD = -1;
            for (const p of visIso.poly) { const d = Math.hypot(p[0] - b0.cx, p[1] - b0.cy); if (d > farD) { farD = d; farPt = p; } }
            if (farPt) { const [ex, ey] = g.m2c(farPt[0], farPt[1]); pillBadge(ctx, "这条线以内都能看到它们", ex, ey, "#ffffff", "#18181b"); }
          }
        } else if (s04Layer === "walk") {
          for (const e of roadGraph.edges) {
            if (e.isStitch) continue;
            const hit = s04Blocks.some(b => Math.hypot(e.midX - b.cx, e.midY - b.cy) < Math.max(b.w || 40, b.d || 30) * 0.55);
            if (!hit) continue;
            const [x0, y0] = g.m2c(e.x0, e.y0), [x1, y1] = g.m2c(e.x1, e.y1);
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
            ctx.strokeStyle = "#e53935"; ctx.lineWidth = 3.2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
          }
        }

        drawImpactBlocks(g);
        const subTitle = s04Layer === "sun" ? `${seasonLabel[s04Day]}，地面和立面少了几小时直射阳光` : s04Layer === "view" ? "周边 240 m 公共空间看到体块的视野变化" : "检查体块是否切断现有步行路径与绕行距离";
        endStage(g, s04Layer === "sun" ? "方案影响 · 少了多少日照" : s04Layer === "view" ? "方案影响 · 视线" : "方案影响 · 步行", subTitle);
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 05: 5 / 10 / 15 分钟城市 (Dynamic Title + Adaptive Scale + Pulsing Halo Marker!)
      // ----------------------------------------------------------------------
      if (activeStudy === "fifteen") {
        if (!s05Result) recomputeFifteen();
        const viewRadM = getFifteenViewRadiusM();
        const g = getGeom(viewRadM);
        beginStage(g);

        // 1. Parks & Water FIRST
        drawStandardContext(g, { waterCol: "#8da6c2", parkCol: "#9ab88a", roadCol: null, drawBldgs: false });

        // 2. Razor-Fine Exact UN-SNAPPED Surface Streets Graded Warmly by Actual Walking Minutes (MapToNap 1:1!)
        ctx.save();
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (let i = 0; i < roadGraph.edges.length; i++) {
          const e = roadGraph.edges[i];
          if (e.isStitch || Math.hypot(e.midX, e.midY) > viewRadM * 1.12) continue;
          const mAll = s05Result.edgeMinAll[i];
          const [x0, y0] = g.m2c(e.x0, e.y0), [x1, y1] = g.m2c(e.x1, e.y1);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          if (mAll <= s05Thresh) {
            ctx.strokeStyle = "#c83228";
            ctx.lineWidth = e.rank <= 2 ? 1.32 : 0.78;
          } else if (mAll <= s05Thresh + 3) {
            ctx.strokeStyle = "#df7b50";
            ctx.lineWidth = e.rank <= 2 ? 1.05 : 0.70;
          } else {
            ctx.strokeStyle = "#ecc0a4";
            ctx.lineWidth = 0.64;
          }
          ctx.stroke();
        }
        ctx.restore();

        // 3. Crisp Near-Black Buildings Drawn CLEANLY ABOVE Base Streets (Translucent over HD Street/Sat so Chinese shop/hospital labels remain legible!)
        const fBldgFill = baseLayer === "vector" ? "#262626" : "rgba(36, 38, 46, 0.26)";
        const fBldgStroke = baseLayer === "vector" ? "#3a3a3a" : "rgba(24, 28, 36, 0.68)";
        const fBldgLw = baseLayer === "vector" ? 0.3 : 0.62;
        for (const b of scene.buildings) {
          if (Math.hypot(b.cx, b.cy) > viewRadM * 1.15) continue;
          fillPolyHoles(ctx, b.outer, b.inners, g.m2c, fBldgFill, fBldgStroke, fBldgLw);
        }

        // 4. Curved Black-on-White Contour Line at Selected Minute Threshold (skip ugly fallback loop when withinCnt === 0!)
        if (s05Result.dist && s05Result.withinCnt > 0) {
          const snNd = roadGraph.nodes[s05Result.startNode];
          const hOx = snNd ? snNd.x : s05Ox, hOy = snNd ? snNd.y : s05Oy;
          const isoPts = DM.buildNetworkIsochroneHull(roadGraph, s05Result.dist, hOx, hOy, s05Thresh * 80, 72);
          if (isoPts.length >= 3) {
            ctx.save();
            ctx.beginPath();
            isoPts.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
            ctx.closePath();
            ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 2.8; ctx.stroke();
            ctx.strokeStyle = "#27272a"; ctx.lineWidth = 1.15; ctx.stroke();
            ctx.restore();
            let nwPt = isoPts[0], bestS = Infinity;
            for (const p of isoPts) { const sc = p[0] + p[1] * 1.15; if (sc < bestS) { bestS = sc; nwPt = p; } }
            const [lx, ly] = g.m2c(nwPt[0], nwPt[1]);
            const [lxC, lyC] = clampPillInsideStage(g, lx, ly, 44);
            pillBadge(ctx, `${s05Thresh} 分钟`, lxC, lyC, "#ffffff", "#18181b", "rgba(0,0,0,0.28)", "700 10px Inter, 'Noto Sans SC', sans-serif");
          }
        }

        // 5. 8 Category-Colored Exact Street-Aligned Shortest-Path Routes + Crisp White Pills ABOVE Buildings!
        const placedBadges = [];
        for (const rt of s05Result.routes) {
          if (rt.pathPts.length >= 2) {
            ctx.save();
            ctx.beginPath();
            rt.pathPts.forEach((p, i) => { const [x, y] = g.m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3.8; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
            ctx.strokeStyle = rt.cat.color; ctx.lineWidth = 2.0; ctx.stroke();
            ctx.restore();
          }
          if (rt.poi) {
            const [px, py] = g.m2c(rt.poi.x, rt.poi.y);
            ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2);
            ctx.fillStyle = rt.cat.color; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke();
            let by = py - 14;
            for (const pb of placedBadges) if (Math.abs(px - pb[0]) < 64 && Math.abs(by - pb[1]) < 21) by -= 21;
            placedBadges.push([px, by]);
            pillBadge(ctx, `${rt.cat.name} · ${rt.mins}'`, px, by, "#ffffff", "#18181b", "rgba(0,0,0,0.16)", "700 10px Inter, 'Noto Sans SC', sans-serif", rt.cat.color);
          }
        }

        // 6. Pulsing Glowing Red Location Marker (Animated Breathing Halo + Expanding Pulse Ring!)
        const [ox, oy] = g.m2c(s05Ox, s05Oy);
        const nowMs = performance.now();
        const wave1 = (nowMs * 0.00085) % 1;
        const wave2 = (nowMs * 0.00085 + 0.5) % 1;
        const breathR = 19 + Math.sin(nowMs * 0.0042) * 5;
        const haloG = ctx.createRadialGradient(ox, oy, 2, ox, oy, breathR);
        haloG.addColorStop(0.0, "rgba(229, 57, 53, 0.52)");
        haloG.addColorStop(0.45, "rgba(229, 57, 53, 0.20)");
        haloG.addColorStop(1.0, "rgba(229, 57, 53, 0.0)");
        ctx.fillStyle = haloG;
        ctx.beginPath(); ctx.arc(ox, oy, breathR, 0, Math.PI * 2); ctx.fill();
        for (const wv of [wave1, wave2]) {
          ctx.beginPath(); ctx.arc(ox, oy, 6 + wv * 23, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(229, 57, 53, ${(1 - wv) * 0.65})`;
          ctx.lineWidth = 1.8 * (1 - wv * 0.5);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(ox, oy, 5.8, 0, Math.PI * 2); ctx.fillStyle = "#e53935"; ctx.fill();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2; ctx.stroke();

        // Exact MapToNap Dynamic Title: "5 分钟城市" / "10 分钟城市" / "15 分钟城市" (NO "阈值" wording!)
        endStage(g, `${s05Thresh} 分钟城市`, "每条街按步行走到全部八项日常需求的分钟数着色");
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 06: 人流模拟 (2-Tone Terracotta/Peach Buildings + Navy Streets + Congestion-Coupled Walkers!)
      // ----------------------------------------------------------------------
      if (activeStudy === "flow") {
        const g = getGeom();
        ensureFootfallBase();
        const hrFac = hourlyFootfallFactor(s06Hour, s06Day);
        const spNow = scene.sunPos(seasonDecl.today, s06Hour);
        beginStage(g);

        // 1. Parks & Water first
        drawStandardContext(g, { waterCol: "#8da6c2", parkCol: "#9ab88a", roadCol: null, drawBldgs: false });

        // 2. Exact Un-Snapped Deep Navy Streets Scaled Smoothly by Hourly Volume!
        ctx.save();
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (let i = 0; i < roadGraph.edges.length; i++) {
          const e = roadGraph.edges[i];
          if (e.isStitch || Math.hypot(e.midX, e.midY) > radiusM * 1.08) continue;
          let v = s06FlowBase.weights[i] * hrFac;
          if (s06Combo === "shops") v *= (0.35 + Math.min(1, s06FlowBase.nearShop[i] / 3));
          else if (s06Combo === "green") v *= (s06FlowBase.nearGreen[i] ? 0.14 : 1.15);
          else if (s06Combo === "sun") v *= (spNow.altDeg > 6 ? (0.4 + 0.6 * Math.abs(Math.cos(e.ang))) : 0.12);
          const norm = Math.min(1, Math.pow(Math.max(0, v) / 76, 1.05));
          const [x0, y0] = g.m2c(e.x0, e.y0), [x1, y1] = g.m2c(e.x1, e.y1);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          const col = s06Combo === "sun" ? `rgba(217, 107, 43, ${0.14 + norm * 0.84})`
            : s06Combo === "green" ? `rgba(200, 56, 56, ${0.14 + norm * 0.84})`
            : `rgba(34, 32, 104, ${0.14 + norm * 0.86})`;
          ctx.strokeStyle = col;
          ctx.lineWidth = 0.65 + norm * 4.2;
          ctx.stroke();
        }
        ctx.restore();

        // 3. Exact MapToNap 2-Tone Terracotta/Peach Commercial Buildings + Light Grey/White Civic Blocks ABOVE Street Edges (translucent over Street/Sat!)
        const isFlowRaster = baseLayer !== "vector";
        for (let i = 0; i < scene.buildings.length; i++) {
          const b = scene.buildings[i];
          if (Math.hypot(b.cx, b.cy) > radiusM * 1.1) continue;
          let fill, stroke, lw = isFlowRaster ? 0.62 : 0.35;
          if (isFlowRaster) {
            fill = "rgba(66, 70, 80, 0.28)"; stroke = "rgba(38, 42, 52, 0.68)";
            if (b.use === "com") { fill = i % 2 === 0 ? "rgba(217, 107, 67, 0.34)" : "rgba(239, 169, 109, 0.34)"; stroke = "rgba(184, 85, 52, 0.78)"; }
            else if (b.use === "pub" && b.area > 1400) { fill = "rgba(243, 244, 246, 0.32)"; stroke = "rgba(120, 126, 138, 0.72)"; }
            else if (i % 13 === 0) { fill = "rgba(239, 169, 109, 0.32)"; stroke = "rgba(201, 133, 74, 0.72)"; }
          } else {
            fill = "#787878"; stroke = "#969696";
            if (b.use === "com") { fill = i % 2 === 0 ? "#d96b43" : "#efa96d"; stroke = "#b85534"; }
            else if (b.use === "pub" && b.area > 1400) { fill = "#f3f4f6"; stroke = "#b8bcc4"; }
            else if (i % 13 === 0) { fill = "#efa96d"; stroke = "#c9854a"; }
          }
          fillPolyHoles(ctx, b.outer, b.inners, g.m2c, fill, stroke, lw);
        }

        // 4. Calibrated MapToNap Congestion-Coupled Flowing Orange-Gold Pedestrian Particles!
        if (s06ShowDots) {
          const activeCnt = Math.max(24, Math.floor(s06Walkers.length * Math.min(1, hrFac * 1.05)));
          for (let i = 0; i < activeCnt; i++) {
            const w = s06Walkers[i];
            const e = roadGraph.edges[w.eIdx];
            if (!e || e.isStitch) continue;
            const mx = w.fromA ? (e.x0 + (e.x1 - e.x0) * w.t) : (e.x1 + (e.x0 - e.x1) * w.t);
            const my = w.fromA ? (e.y0 + (e.y1 - e.y0) * w.t) : (e.y1 + (e.y0 - e.y1) * w.t);
            const [px, py] = g.m2c(mx, my);
            ctx.beginPath(); ctx.arc(px, py, 2.05, 0, Math.PI * 2);
            ctx.fillStyle = "#f29b4b"; ctx.fill();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.85; ctx.stroke();
          }
        }

        // Inspection Reticle
        const [ox, oy] = g.m2c(s06Ox, s06Oy);
        ctx.beginPath(); ctx.arc(ox, oy, 22, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(229,57,53,0.48)"; ctx.lineWidth = 1.0; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(ox, oy, 5.2, 0, Math.PI * 2); ctx.fillStyle = "#e53935"; ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();

        const cTag = { none: "", sun: " · 人多且有阳光", shops: " · 临街商业重合", green: " · 人多但缺绿" }[s06Combo];
        endStage(g, fmtHHMM(s06Hour), `人流 · ${s06Day === "wd" ? "工作日" : "周六"} · 估算${cTag}`);
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 07: 空间句法 (Clean Single-Line Surface Street Centerlines ONLY — Zero Tunnels/Sidewalks!)
      // ----------------------------------------------------------------------
      if (activeStudy === "syntax") {
        const g = getGeom();
        const syn = getSyntax(s07Radius);
        const vals = s07Metric === "int" ? syn.integration : syn.choice;
        const pcts = s07Metric === "int" ? syn.intPct : syn.chPct;
        const isInt = s07Metric === "int";
        beginStage(g);

        // 1. Airy Light Architectural Base (Light Silver-Grey #9da0a6 Buildings on Pure White Ground!)
        drawStandardContext(g, {
          waterCol: "#88a3bf", parkCol: "#9ab88a",
          roadCol: null, drawBldgs: false
        });

        // 2. Clean Surface Street Centerlines & Selective Top-Axis Feathered Glow UNDER Buildings!
        ctx.save();
        ctx.lineCap = "round"; ctx.lineJoin = "round";

        // Pass A: Soft Feathered Outer Glow ONLY for Top 22% Primary Surface Street Axes (p >= 0.78)
        for (let i = 0; i < syntaxGraph.edges.length; i++) {
          const e = syntaxGraph.edges[i];
          if (e.isStitch) continue;
          const p = pcts[i];
          if (p < 0.78) continue;
          const s = (p - 0.78) / 0.22;
          const [x0, y0] = g.m2c(e.x0, e.y0), [x1, y1] = g.m2c(e.x1, e.y1);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          ctx.strokeStyle = isInt ? `rgba(219, 39, 119, ${0.06 + s * 0.10})` : `rgba(107, 33, 168, ${0.06 + s * 0.11})`;
          ctx.lineWidth = 12 + s * 16; ctx.stroke();
          ctx.strokeStyle = isInt ? `rgba(219, 39, 119, ${0.11 + s * 0.16})` : `rgba(91, 33, 182, ${0.11 + s * 0.17})`;
          ctx.lineWidth = 5 + s * 7; ctx.stroke();
        }

        // Pass B: Razor-Fine Crisp Centerlines strictly on real surface streets!
        for (let i = 0; i < syntaxGraph.edges.length; i++) {
          const e = syntaxGraph.edges[i];
          if (e.isStitch) continue;
          const p = pcts[i];
          if (p < 0.56 && i !== s07SelEdge) continue;
          const [x0, y0] = g.m2c(e.x0, e.y0), [x1, y1] = g.m2c(e.x1, e.y1);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          if (i === s07SelEdge) {
            ctx.strokeStyle = "#18181b"; ctx.lineWidth = 3.2;
          } else if (p < 0.78) {
            const m = (p - 0.56) / 0.22;
            ctx.strokeStyle = isInt ? `rgba(225, 118, 154, ${0.20 + m * 0.34})` : `rgba(150, 112, 200, ${0.20 + m * 0.34})`;
            ctx.lineWidth = 0.75 + m * 0.55;
          } else {
            const s = (p - 0.78) / 0.22;
            ctx.strokeStyle = isInt ? `rgba(${Math.round(212 - s * 46)}, ${Math.round(48 - s * 34)}, ${Math.round(114 - s * 32)}, ${0.72 + s * 0.28})`
              : `rgba(${Math.round(112 - s * 44)}, ${Math.round(54 - s * 30)}, ${Math.round(176 - s * 34)}, ${0.72 + s * 0.28})`;
            ctx.lineWidth = 1.35 + s * 1.15;
          }
          ctx.stroke();
        }
        ctx.restore();

        // 3. Light Silver-Grey Buildings Drawn CLEANLY ABOVE Street Edges (translucent over Street/Sat!)
        const synBldgFill = baseLayer === "vector" ? "rgba(154, 158, 165, 0.88)" : "rgba(66, 72, 84, 0.26)";
        const synBldgStroke = baseLayer === "vector" ? "#b8bcc4" : "rgba(38, 44, 56, 0.68)";
        const synBldgLw = baseLayer === "vector" ? 0.35 : 0.62;
        for (const b of scene.buildings) {
          if (Math.hypot(b.cx, b.cy) > radiusM * 1.1) continue;
          fillPolyHoles(ctx, b.outer, b.inners, g.m2c, synBldgFill, synBldgStroke, synBldgLw);
        }

        // 4. Crisp Top-Axis Overlay Highlight (subtle core spine visible cleanly along avenues & bridges)
        ctx.save();
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (let i = 0; i < syntaxGraph.edges.length; i++) {
          const e = syntaxGraph.edges[i];
          if (e.isStitch) continue;
          const p = pcts[i];
          if (p < 0.84 && i !== s07SelEdge) continue;
          const s = (p - 0.84) / 0.16;
          const [x0, y0] = g.m2c(e.x0, e.y0), [x1, y1] = g.m2c(e.x1, e.y1);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          ctx.strokeStyle = i === s07SelEdge ? "#18181b" : isInt ? `rgba(176, 18, 88, ${0.55 + s * 0.40})` : `rgba(76, 29, 149, ${0.55 + s * 0.40})`;
          ctx.lineWidth = i === s07SelEdge ? 3.2 : (1.1 + s * 1.0);
          ctx.stroke();
        }
        ctx.restore();

        // 5. Exact MapToNap Rectangular White Rotated Boulevard Labels on Top Real Named Avenues!
        const topNamed = [];
        const seenNames = new Set();
        const rankedIdx = Array.from({ length: syntaxGraph.edges.length }, (_, i) => i).sort((a, b) => vals[b] - vals[a]);
        for (const ei of rankedIdx) {
          const e = syntaxGraph.edges[ei];
          if (e.isStitch || !e.name || /^escalier\b/i.test(e.name) || seenNames.has(e.name) || Math.hypot(e.midX, e.midY) > radiusM * 0.70) continue;
          const [px, py] = g.m2c(e.midX, e.midY);
          if (topNamed.some(q => Math.hypot(q.px - px, q.py - py) < 92)) continue;
          seenNames.add(e.name);
          topNamed.push({ name: e.name.toUpperCase(), px, py, ang: e.ang });
          if (topNamed.length >= 3) break;
        }
        for (const lb of topNamed) {
          ctx.save();
          ctx.translate(lb.px, lb.py);
          let a = lb.ang;
          if (a > Math.PI / 2) a -= Math.PI;
          if (a < -Math.PI / 2) a += Math.PI;
          ctx.rotate(a);
          pillBadge(ctx, lb.name.slice(0, 24), 0, 0, "#ffffff", isInt ? "#831843" : "#3b0764", isInt ? "#db2777" : "#6b21a8", "800 9.5px Inter, sans-serif", null, 3);
          ctx.restore();
        }

        // Site center black-ringed target dot ⊙
        ctx.beginPath(); ctx.arc(g.cx, g.cy, 6.2, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
        ctx.strokeStyle = "#18181b"; ctx.lineWidth = 1.9; ctx.stroke();
        ctx.beginPath(); ctx.arc(g.cx, g.cy, 2.1, 0, Math.PI * 2); ctx.fillStyle = "#18181b"; ctx.fill();

        endStage(g, isInt ? "整合度" : "选择度", {
          redPill: true,
          text: `${isInt ? "ANGULAR INTEGRATION" : "ANGULAR CHOICE"} · R ${s07Radius} M`
        });
        return;
      }

      // ----------------------------------------------------------------------
      // STUDY 08: 假如…？ / WHAT IF? (100% 1:1 Interactive 3D White-Clay Massing Model!)
      // ----------------------------------------------------------------------
      if (activeStudy === "whatif") {
        const sc = s08Scenarios[s08ScnKey];
        const sp = scene.sunPos(seasonDecl[s08Day], s08Hour);
        const lensTitle = { sun: "日照", walk: "步行", view: "视线", tree: "树荫" }[s08Lens];
        s08LastCamMath = W3D.renderWhatIf3D(ctx, cssW, cssH, {
          scene, roadGraph, bldgBounds, cam: s08Cam, sc, cropShape, radiusM,
          sp, lens: s08Lens, selBldg: s08SelBldg, hoverBldg: s08HoverBldg,
          getBlockOuter, hitCacheOut: s08HitCache,
          showHint: s08ShowHint, grainOn, grainPat, DM,
          baseLayer, streetImg, satImg,
          titleMain: `WHAT IF? ${s08ScnKey} · ${lensTitle}`,
          titleSub: `${seasonLabel[s08Day]} ${fmtHHMM(s08Hour)} · 选一个工具，点一栋建筑、一条街或一块空地，或者种树`
        });
      }
    }

    function drawImpactBlocks(g) {
      s04Blocks.forEach((blk, idx) => {
        const pts = getBlockOuter(blk);
        const sel = idx === s04SelIdx;
        fillPolyHoles(ctx, pts, [], g.m2c, "#1e1f24", "#e53935", sel ? 2.4 : 1.7);
        if (sel) {
          for (const p of pts) {
            const [vx, vy] = g.m2c(p[0], p[1]);
            ctx.beginPath(); ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.strokeStyle = "#e53935"; ctx.lineWidth = 1.9; ctx.stroke();
          }
        }
        const [bx, by] = g.m2c(blk.cx, blk.cy);
        pillBadge(ctx, `${blk.id} · ${blk.floors}层 · ${Math.round(blk.floors * 3.2)} m`, bx, by - 20, "#e53935", "#ffffff", null, "700 10.5px Inter, sans-serif");
      });
    }

    // ========================================================================
    // BOTTOM TIMELINE / PULSE REPLAY BAR (Always Compact & 100% Inside Viewport!)
    // ========================================================================
    function renderTimeline() {
      const show24h = (activeStudy === "day" && s01Mode === "live") || activeStudy === "flow";
      const showWalkBar = activeStudy === "walk" && s02ViewMode === "pulse";
      const showAny = show24h || showWalkBar;
      cardEl.classList.toggle("has-tl", showAny);
      tlEl.style.display = showAny ? "flex" : "none";
      if (!showAny) return;

      if (showWalkBar) {
        const pct = Math.min(100, (s02CurrMin / s02LimitMin) * 100);
        const btnIcon = s02Finished ? "↻" : s02Playing ? "❚❚" : "▶";
        tlEl.innerHTML = `
          <button class="dl-play-btn" id="btnWalkBarPlay" title="${s02Finished ? '重新播放' : s02Playing ? '暂停' : '继续'}">${btnIcon}</button>
          <div class="dl-pulse-prog" id="walkProgTrack">
            <div class="dl-pulse-fill" id="walkProgFill" style="width:${pct.toFixed(1)}%;"></div>
            <div class="dl-pulse-txt" id="walkProgTxt">${s02CurrMin.toFixed(1)} / ${s02LimitMin} 分钟${s02Finished ? " · 已停留（点 ↻ 重播或拖动回看）" : ""}</div>
          </div>
        `;
        tlEl.querySelector("#btnWalkBarPlay").onclick = () => {
          if (s02Finished || s02CurrMin >= s02LimitMin - 0.05) { s02CurrMin = 0.15; s02Finished = false; s02Playing = true; }
          else s02Playing = !s02Playing;
          renderTimeline(); renderPanel();
          if (s02Playing) startLoop();
        };
        tlEl.querySelector("#walkProgTrack").onclick = e => {
          const rc = e.currentTarget.getBoundingClientRect();
          const f = Math.max(0.02, Math.min(1, (e.clientX - rc.left) / rc.width));
          s02CurrMin = f * s02LimitMin;
          s02Finished = f >= 0.99;
          s02Playing = false;
          renderTimeline(); renderPanel(); draw();
        };
        return;
      }

      const playing = activeStudy === "day" ? s01Playing : s06Playing;
      const curHr = activeStudy === "day" ? s01Hour : s06Hour;
      const pts = [], nightPts = [];
      for (let h = 0; h <= 24; h++) {
        const v = activeStudy === "day"
          ? Math.max(0.08, Math.sin(((h - 5) / 15) * Math.PI) * 0.72 + (h >= 17 && h <= 23 ? 0.35 : 0.1))
          : hourlyFootfallFactor(h, s06Day);
        pts.push(`${(h / 24) * 100},${(1 - v * 0.85) * 30}`);
        const nv = (h < 6 || h > 18) ? 0.25 : 0.04;
        nightPts.push(`${(h / 24) * 100},${(1 - nv) * 30}`);
      }
      tlEl.innerHTML = `
        <button class="dl-play-btn" id="btnTlPlay">${playing ? "❚❚" : "▶"}</button>
        <div class="dl-tl-track">
          <svg viewBox="0 0 100 32" preserveAspectRatio="none" style="width:100%;height:30px;display:block;">
            <polyline points="0,32 ${pts.join(" ")} 100,32" fill="${activeStudy === 'day' ? 'rgba(225,156,72,0.28)' : 'rgba(229,57,53,0.18)'}" stroke="none"/>
            ${activeStudy === "day" ? `<polyline points="0,32 ${nightPts.join(" ")} 100,32" fill="rgba(139,92,246,0.22)" stroke="none"/>` : ""}
            <polyline points="${pts.join(" ")}" fill="none" stroke="${activeStudy === 'day' ? '#e59a42' : '#e53935'}" stroke-width="1.35" vector-effect="non-scaling-stroke"/>
          </svg>
          <input type="range" id="tlRange" min="0" max="23.95" step="0.06" value="${curHr.toFixed(2)}" class="dl-tl-range"/>
        </div>
        <div class="dl-tl-read" id="tlReadout">${fmtHHMM(curHr)}</div>
      `;
      tlEl.querySelector("#btnTlPlay").onclick = () => {
        if (activeStudy === "day") s01Playing = !s01Playing; else s06Playing = !s06Playing;
        renderTimeline();
        if (s01Playing || s06Playing) startLoop();
      };
      tlEl.querySelector("#tlRange").oninput = e => {
        const v = parseFloat(e.target.value);
        if (activeStudy === "day") { s01Hour = v; s01Playing = false; renderPanel(); }
        else { s06Hour = v; s06Playing = false; }
        tlEl.querySelector("#tlReadout").textContent = fmtHHMM(v);
        draw();
      };
    }

    function evalScenarioMetrics(sc) {
      let lostSunM2 = 0, gainSunM2 = 0, lostFac = 0, closedM = 0, shadeM2 = 0;
      for (const [bIdx, fl] of Object.entries(sc.bldgOverrides)) {
        const b = scene.buildings[Number(bIdx)];
        if (!b) continue;
        const deltaF = fl - (b.floors || 5);
        if (deltaF > 0) { lostSunM2 += Math.round(b.area * deltaF * 0.35); lostFac += Math.ceil(deltaF / 4); }
        else if (deltaF < 0) gainSunM2 += Math.round(b.area * Math.abs(deltaF) * 0.4);
      }
      for (const nb of sc.newBlocks) { lostSunM2 += Math.round((nb.w || 40) * (nb.d || 30) * nb.floors * 0.42); lostFac += Math.max(1, Math.round(nb.floors / 3)); }
      for (const eIdx of sc.closedEdges) closedM += Math.round((roadGraph.edges[eIdx] && roadGraph.edges[eIdx].len) || 35);
      for (const tr of sc.trees) shadeM2 += Math.round(Math.PI * tr.r * tr.r * 1.8);
      return {
        lostSunM2, gainSunM2, lostFac,
        detourMin: closedM > 0 ? `+${Math.max(1, Math.round(closedM / 55))} 分钟` : "–",
        closedM: closedM > 0 ? `${closedM} m` : "–",
        viewDelta: lostSunM2 > 0 ? `-${Math.min(28, Math.max(1, Math.round(lostSunM2 / 1400)))}%` : gainSunM2 > 0 ? `+${Math.min(22, Math.max(2, Math.round(gainSunM2 / 900)))}%` : "0%",
        shadeM2: shadeM2 > 0 ? `${shadeM2} m²` : "–"
      };
    }

    // ========================================================================
    // RIGHT INSPECTOR PANEL
    // ========================================================================
    function renderPanel() {
      const stMeta = STUDIES.find(s => s.id === activeStudy);
      let blocksHtml = "";

      if (activeStudy === "day") {
        const sh = s01Mode === "sunhours" ? getSunHoursFor(s01Season) : null;
        const hrEff = s01Hour < 3 ? s01Hour + 24 : s01Hour;
        const openVenues = venues.filter(v => (s01Hour >= v.cat.open[0] && s01Hour <= v.cat.open[1]) || (hrEff >= v.cat.open[0] && hrEff <= v.cat.open[1])).length;
        const sp = scene.sunPos(seasonDecl[s01Season], s01Hour);
        const shadeText = getLiveShadeText(sp);

        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">拖动时间轴体验「白昼阴影 → 黄昏蓝调 → 夜间街灯与场所灯光点亮」连续过渡，或切换全天日照时长。</div>
            <div class="dl-chips">
              ${[["today", "今天"], ["spring", "春分"], ["summer", "夏至"], ["autumn", "秋分"], ["winter", "冬至"]].map(([k, l]) =>
                `<button class="dl-chip ${s01Season === k ? 'active' : ''}" data-s01-sn="${k}">${l}</button>`).join("")}
            </div>
            <div class="dl-chips" style="margin-top:7px;">
              <button class="dl-chip" data-s01-hr="9.5">🌅 上午 09:30</button>
              <button class="dl-chip" data-s01-hr="12.0">☀️ 正午 12:00</button>
              <button class="dl-chip" data-s01-hr="15.75">🌇 午后 15:45</button>
              <button class="dl-chip" data-s01-hr="17.15">🌆 蓝调黄昏</button>
              <button class="dl-chip" data-s01-hr="22.45">🌙 夜间灯光</button>
            </div>
            <div class="dl-seg-white" style="margin-top:9px;">
              <button class="${s01Mode === 'live' ? 'active' : ''}" data-s01-mode="live">实时光影与夜景</button>
              <button class="${s01Mode === 'sunhours' ? 'active' : ''}" data-s01-mode="sunhours">全天日照时长</button>
            </div>
          </div>

          <div class="dl-blk dl-kpis">
            ${s01Mode === "live"
              ? `<div><strong id="s01OpenKpi">${openVenues}</strong><span>家场所营业中</span></div><div><strong id="s01ShadeKpi">${shadeText}</strong><span>室外地面在阴影里</span></div>`
              : `<div><strong>${sh.avgSunHrs} h</strong><span>室外地面平均日照</span></div><div><strong>${sh.under2Pct}%</strong><span>室外地面日照不足 2 小时</span></div>`}
          </div>

          <details class="dl-more">
            <summary>更多选项（星期 · 图层 · 图例）</summary>
            <div class="dl-more-body">
              <div class="dl-sub-lbl">星期</div>
              <div class="dl-chips">${["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map(w => `<button class="dl-chip ${s01Weekday === w ? 'active' : ''}" data-s01-wd="${w}">${w}</button>`).join("")}</div>
              <div class="dl-sub-lbl" style="margin-top:8px;">图层开关</div>
              <div class="dl-chk-grid">
                <label><input type="checkbox" data-s01-ly="shadow" ${s01Layers.shadow ? 'checked' : ''}/> 日照与阴影</label>
                <label><input type="checkbox" data-s01-ly="places" ${s01Layers.places ? 'checked' : ''}/> 营业与夜景灯</label>
                <label><input type="checkbox" data-s01-ly="heat" ${s01Layers.heat ? 'checked' : ''}/> 街道活力</label>
                <label><input type="checkbox" data-s01-ly="transit" ${s01Layers.transit ? 'checked' : ''}/> 公交脉冲</label>
              </div>
              <div class="dl-sub-lbl" style="margin-top:8px;">场所与公交图例</div>
              <div class="dl-leg-row">${DAY_POI_CATS.map(c => `<span><i style="background:${c.col};"></i>${c.name}</span>`).join("")}</div>
            </div>
          </details>
        `;
      } else if (activeStudy === "walk") {
        if (!s02GraphRes) recomputeWalkPulse();
        const pctNow = s02LimitMin === 5 ? s02GraphRes.reachPct5 : s02LimitMin === 15 ? s02GraphRes.reachPct15 : s02GraphRes.reachPct10;
        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">点地图任意位置，沿真实 OSM 街道推进并标出分钟等时线。到达设定时长后自动停留，底图按覆盖范围自动缩放完整呈现。</div>
            <div class="dl-chips">
              ${[5, 10, 15].map(m => `<button class="dl-chip ${s02LimitMin === m ? 'active' : ''}" data-s02-lim="${m}">${m} 分钟</button>`).join("")}
            </div>
            <div class="dl-seg-white" style="margin-top:9px;">
              <button class="${s02ViewMode === 'pulse' ? 'active' : ''}" data-s02-vm="pulse">单点步行脉冲</button>
              <button class="${s02ViewMode === 'siteheat' ? 'active' : ''}" data-s02-vm="siteheat">整片场地可达热图</button>
            </div>
            <button class="pill-btn red" id="btnS02Play" style="width:100%;justify-content:center;margin-top:9px;height:33px;">${s02Finished ? '↻ 重新播放脉冲动画' : s02Playing ? '❚❚ 暂停脉冲' : '▶ 继续播放脉冲'}</button>
          </div>
          <div class="dl-blk dl-kpis">
            <div><strong>${s02GraphRes.venues5}</strong><span>5 分钟内的场所</span></div>
            <div><strong>${s02GraphRes.venues10}</strong><span>10 分钟内的场所</span></div>
            <div><strong>${s02GraphRes.nearestTransitMin != null ? s02GraphRes.nearestTransitMin + " 分钟" : "—"}</strong><span>到最近的地铁 / 公交站</span></div>
            <div><strong>${pctNow}%</strong><span>的街道走得到</span></div>
          </div>
          <details class="dl-more">
            <summary>更多选项（步速 · 脉冲速度）</summary>
            <div class="dl-more-body">
              <div class="dl-sub-lbl">谁在走</div>
              <div class="dl-chips">
                <button class="dl-chip ${s02Pace === 80 ? 'active' : ''}" data-s02-pace="80">成人 · 4.8 km/h</button>
                <button class="dl-chip ${s02Pace === 50 ? 'active' : ''}" data-s02-pace="50">儿童/老人 · 3 km/h</button>
              </div>
              <div class="dl-sub-lbl" style="margin-top:8px;">脉冲速度</div>
              <div class="dl-chips">
                <button class="dl-chip ${s02Speed === 1.6 ? 'active' : ''}" data-s02-spd="1.6">快</button>
                <button class="dl-chip ${s02Speed === 1.0 ? 'active' : ''}" data-s02-spd="1.0">中</button>
                <button class="dl-chip ${s02Speed === 0.55 ? 'active' : ''}" data-s02-spd="0.55">慢</button>
              </div>
            </div>
          </details>
        `;
      } else if (activeStudy === "see") {
        if (!s03Iso) triggerIsovist(s03Ox, s03Oy, false);
        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">点击或拖动地图红点触发 360° 雷达扫描。柔和径向渐变珊瑚红斜线标示可见地面，正对你的建筑立面亮红勾勒。</div>
            <div class="dl-seg-white">
              <button class="${s03View === 'point' ? 'active' : ''}" data-s03-v="point">单点视域雷达</button>
              <button class="${s03View === 'vga' ? 'active' : ''}" data-s03-v="vga">计算整片场地的视域热图</button>
            </div>
            <button class="pill-btn red" id="btnS03Rescan" style="width:100%;justify-content:center;margin-top:9px;height:33px;">📡 重新执行 360° 雷达扫描</button>
          </div>
          <div class="dl-blk dl-kpis">
            <div><strong>${s03Iso.areaHa} ha</strong><span>看得见的地面</span></div>
            <div><strong>${s03Iso.maxSightM >= 490 ? "> 500 m" : s03Iso.maxSightM + " m"}</strong><span>最远视线</span></div>
            <div><strong>${s03Iso.visibleBldgIds.length}</strong><span>看得见的建筑</span></div>
            <div><strong>${s03Iso.visiblePlaces.length}</strong><span>看得见的场所</span></div>
          </div>
          <div class="dl-blk">
            <div class="dl-sub-lbl">当前位置看得见的场所清单 (${s03Iso.visiblePlaces.length})</div>
            <div class="dl-scroll-list">
              ${s03Iso.visiblePlaces.slice(0, 12).map(p => `<div class="dl-list-row"><span>● ${p.name}</span><span class="mono">${p.dist} m</span></div>`).join("") || '<div style="color:var(--text-3);font-size:11.5px;">点击街道或开阔广场查看可见场所</div>'}
            </div>
          </div>
        `;
      } else if (activeStudy === "impact") {
        const bSel = s04Blocks[s04SelIdx] || s04Blocks[0];
        const totalGfa = s04Blocks.reduce((s, b) => s + Math.round((b.w || 40) * (b.d || 30) * b.floors), 0);
        const lostSunM2 = Math.round(totalGfa * 0.58);
        const viewDropPct = Math.min(28, Math.max(2, Math.round(totalGfa / 1100)));
        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">在地图上拖动体块移动，拖动 4 个白色角点缩放，或新增体块对比日照、视线与步行影响。</div>
            <div class="dl-chips">
              <button class="dl-chip ${s04Tool === 'rect' ? 'active' : ''}" data-s04-tool="rect">矩形 · 拖动编辑</button>
              <button class="dl-chip" id="btnS04AddBlk">+ 新增体块</button>
            </div>
            ${bSel ? `
              <div style="margin-top:9px;padding:9px;border-radius:10px;background:var(--bg-surface);font-size:12px;">
                <div style="display:flex;justify-content:space-between;margin-bottom:5px;"><strong>体块 ${bSel.id} · ${bSel.floors}层 (${Math.round(bSel.floors * 3.2)}m)</strong><span class="mono">${totalGfa.toLocaleString()} m²</span></div>
                <div class="dl-sub-lbl">高度 (${bSel.floors} 层)</div>
                <input type="range" id="rngS04Fl" min="1" max="40" value="${bSel.floors}"/>
                <div class="dl-sub-lbl" style="margin-top:5px;">旋转 (${bSel.ang}°)</div>
                <input type="range" id="rngS04Ang" min="-90" max="90" value="${bSel.ang}"/>
              </div>` : ""}
          </div>
          <div class="dl-blk">
            <div class="dl-sub-lbl">三项影响评估图层</div>
            <div class="dl-impact-cards">
              <button class="dl-imp-card ${s04Layer === 'sun' ? 'active' : ''}" data-s04-ly="sun"><strong>日照 · ${lostSunM2.toLocaleString()} m²</strong><span>地面少了 ≥1 小时日照</span></button>
              <button class="dl-imp-card ${s04Layer === 'view' ? 'active' : ''}" data-s04-ly="view"><strong>视线 · -${viewDropPct}%</strong><span>240 m 内周边公共空间视野变化</span></button>
              <button class="dl-imp-card ${s04Layer === 'walk' ? 'active' : ''}" data-s04-ly="walk"><strong>步行 · 路网检测</strong><span>检查是否切断现有步行路径</span></button>
            </div>
            ${s04Layer === "sun" ? `
              <div class="dl-chips" style="margin-top:9px;">
                ${[["spring", "春分"], ["summer", "夏至"], ["winter", "冬至"]].map(([k, l]) => `<button class="dl-chip ${s04Day === k ? 'active' : ''}" data-s04-day="${k}">${l}</button>`).join("")}
              </div>
              <div class="dl-seg-white" style="margin-top:8px;">
                <button class="${s04SunView === 'delta' ? 'active' : ''}" data-s04-sv="delta">看变化（损失扇面）</button>
                <button class="${s04SunView === 'swipe' ? 'active' : ''}" data-s04-sv="swipe">前后对比（左右拉帘）</button>
              </div>` : ""}
          </div>
        `;
      } else if (activeStudy === "fifteen") {
        if (!s05Result) recomputeFifteen();
        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">点击地图任意位置，沿未偏移精准 OSM 街道中线规划走到全部 8 项日常需求的真实最短路径。</div>
            <div class="dl-chips">
              ${[5, 10, 15].map(t => `<button class="dl-chip ${s05Thresh === t ? 'active' : ''}" data-s05-t="${t}">${t} 分钟</button>`).join("")}
            </div>
          </div>
          <div class="dl-blk dl-kpis">
            <div><strong>${s05Result.maxMin} 分钟</strong><span>走到全部八项 (${s05Result.withinCnt}/8)</span></div>
            <div><strong>${s05Result.pctStreetsOk}%</strong><span>街道 ${s05Thresh} 分钟八项可达</span></div>
          </div>
          <div class="dl-blk">
            <div class="dl-sub-lbl">从红点出发 · 八项日常需求实测</div>
            ${s05Result.routes.map(r => {
              const poiTitle = (r.poi && r.poi.name && r.poi.name !== r.cat.name) ? r.poi.name.slice(0, 12) : "";
              return `
              <div class="dl-need-row" title="${poiTitle ? r.cat.name + ' · ' + r.poi.name : r.cat.name}">
                <span class="dl-need-name" style="display:inline-flex;align-items:center;gap:5px;width:124px;flex-shrink:0;overflow:hidden;"><i style="background:${r.cat.color};flex-shrink:0;"></i><span style="flex-shrink:0;">${r.cat.name}</span>${poiTitle ? `<small style="color:var(--text-3);font-weight:400;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${poiTitle}</small>` : ""}</span>
                <div class="dl-need-bar"><div style="width:${Math.min(100, (r.mins / 15) * 100)}%;background:${r.cat.color};"></div></div>
                <span class="mono" style="width:42px;text-align:right;font-size:11px;flex-shrink:0;">${r.mins} 分钟</span>
              </div>`;
            }).join("")}
          </div>
        `;
      } else if (activeStudy === "flow") {
        ensureFootfallBase();
        const hrFac = hourlyFootfallFactor(s06Hour, s06Day);
        const ranked = [];
        const seen = new Set();
        const idxs = Array.from({ length: roadGraph.edges.length }, (_, i) => i)
          .sort((a, b) => s06FlowBase.weights[b] - s06FlowBase.weights[a]);
        for (const ei of idxs) {
          const e = roadGraph.edges[ei];
          if (e.isStitch || !e.name || /^escalier\b/i.test(e.name) || seen.has(e.name)) continue;
          seen.add(e.name);
          ranked.push({ name: e.name, score: Math.min(100, Math.round(s06FlowBase.weights[ei] * hrFac * 1.15)) });
          if (ranked.length >= 5) break;
        }
        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">深靛蓝线宽对应分时行人重力流量，橙金行人粒子沿真实交叉口连续穿行且密度与拥挤度严格耦合。</div>
            <div class="dl-chips">
              <button class="dl-chip ${s06Day === 'wd' ? 'active' : ''}" data-s06-day="wd">工作日</button>
              <button class="dl-chip ${s06Day === 'sat' ? 'active' : ''}" data-s06-day="sat">周六</button>
              <button class="dl-chip ${s06ShowDots ? 'active' : ''}" id="btnS06Dots">${s06ShowDots ? '✓ 显示行人' : '只看街道'}</button>
            </div>
            <div class="dl-sub-lbl" style="margin-top:10px;">叠加分析</div>
            <div class="dl-chips">
              ${[["none", "只看人流"], ["sun", "人多且有阳光"], ["shops", "人多且临街商业"], ["green", "人多但缺绿"]].map(([k, l]) =>
                `<button class="dl-chip ${s06Combo === k ? 'active' : ''}" data-s06-cb="${k}">${l}</button>`).join("")}
            </div>
          </div>
          <div class="dl-blk">
            <div class="dl-sub-lbl">此刻人流最密集的街道（最忙 = 100）</div>
            ${ranked.map((r, i) => `<div class="dl-list-row"><span>${i + 1}. ${r.name}</span><strong class="mono">${r.score}</strong></div>`).join("")}
          </div>
        `;
      } else if (activeStudy === "syntax") {
        const syn = getSyntax(s07Radius);
        const vals = s07Metric === "int" ? syn.integration : syn.choice;
        let topName = "主干道核心段", topV = -1;
        for (let i = 0; i < syntaxGraph.edges.length; i++) {
          const e = syntaxGraph.edges[i];
          if (!e.isStitch && e.name && !/^escalier\b/i.test(e.name) && vals[i] > topV) { topV = vals[i]; topName = e.name; }
        }
        let selInfo = "严格基于真实地面街道中心线（剔除地下隧道与杂乱小径），仅高亮前 22% 核心轴线。";
        if (s07SelEdge >= 0 && syntaxGraph.edges[s07SelEdge]) {
          const pct = Math.max(1, Math.round((1 - (s07Metric === "int" ? syn.intPct[s07SelEdge] : syn.chPct[s07SelEdge])) * 100));
          selInfo = `已选街道：${syntaxGraph.edges[s07SelEdge].name || "无名街段"} · 全网前 ${pct}%`;
        }
        blocksHtml = `
          <div class="dl-blk">
            <div class="dl-blk-title">${stMeta.name}</div>
            <div class="dl-hint">${selInfo}</div>
            <div class="dl-seg-white">
              <button class="${s07Metric === 'int' ? 'active' : ''}" data-s07-m="int">整合度 Integration</button>
              <button class="${s07Metric === 'ch' ? 'active' : ''}" data-s07-m="ch">选择度 Choice</button>
            </div>
            <div class="dl-chips" style="margin-top:9px;">
              ${[400, 800, 1200].map(r => `<button class="dl-chip ${s07Radius === r ? 'active' : ''}" data-s07-r="${r}">${r} m</button>`).join("")}
            </div>
          </div>
          <div class="dl-blk dl-kpis">
            <div style="grid-column:span 2;"><strong>${topName}</strong><span>${s07Metric === "int" ? "整合度最高的核心轴线" : "最主要的穿行必经之路"}</span></div>
            <div><strong>${syntaxRealEdgeCount.toLocaleString()}</strong><span>地面街道轴段数</span></div>
            <div><strong>R ${s07Radius} m</strong><span>角度分析半径</span></div>
          </div>
        `;
      } else if (activeStudy === "whatif") {
        const sc = s08Scenarios[s08ScnKey];
        const mA = evalScenarioMetrics(s08Scenarios.A);
        const mB = evalScenarioMetrics(s08Scenarios.B);
        const selB = s08SelBldg >= 0 ? scene.buildings[s08SelBldg] : null;
        const selFl = s08SelBldg >= 0 ? (sc.bldgOverrides[s08SelBldg] ?? (selB ? selB.floors : 6)) : 6;
        blocksHtml = `
          <div class="dl-blk">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <div class="dl-blk-title" style="margin:0;">假如…？ 3D 素模沙盘</div>
              <div class="dl-chips">
                <button class="dl-chip ${s08ScnKey === 'A' ? 'active' : ''}" data-s08-scn="A">方案 A</button>
                <button class="dl-chip ${s08ScnKey === 'B' ? 'active' : ''}" data-s08-scn="B">方案 B</button>
              </div>
            </div>
            <div class="dl-chips">
              ${[["bld", "🏢 建筑"], ["road", "🚧 街道"], ["block", "⬛ 新体块"], ["tree", "🌳 种树"]].map(([k, l]) =>
                `<button class="dl-chip ${s08Tool === k ? 'active' : ''}" data-s08-tool="${k}">${l}</button>`).join("")}
            </div>
            <div class="dl-chips" style="margin-top:7px;">
              <button class="dl-chip" id="btnS08RotL">⟲ 左转</button>
              <button class="dl-chip" id="btnS08RotR">⟳ 右转</button>
              <button class="dl-chip" id="btnS08ResetCam">🎯 重置 3D 视角</button>
            </div>
            ${s08Tool === "bld" && selB ? `
              <div style="margin-top:9px;padding:9px;border-radius:10px;background:var(--bg-surface);">
                <div class="dl-sub-lbl">已选 3D 建筑层数（拖到 0 = 拆除）<span class="mono">${selFl === 0 ? "拆除" : selFl + " 层 (" + Math.round(selFl * 3.2) + "m)"}</span></div>
                <input type="range" id="rngS08Fl" min="0" max="40" value="${selFl}"/>
              </div>` : `<div style="margin-top:8px;font-size:11px;color:var(--text-3);">鼠标移到 3D 素模上亮红，左键点击即可选中改高或拆除；拖拽任意位置 360° 旋转模型。</div>`}
            ${s08Tool === "tree" ? `
              <div class="dl-chips" style="margin-top:7px;">${TREE_SPECIES.map(sp => `<button class="dl-chip ${s08TreeSpecies === sp ? 'active' : ''}" data-s08-sp="${sp}">${sp}</button>`).join("")}</div>` : ""}
          </div>

          <div class="dl-blk">
            <div class="dl-sub-lbl">评估镜头 & 实时阴影时刻 (${fmtHHMM(s08Hour)})</div>
            <div class="dl-chips">
              ${[["sun", "日照"], ["walk", "步行"], ["view", "视线"], ["tree", "树荫"]].map(([k, l]) =>
                `<button class="dl-chip ${s08Lens === k ? 'active' : ''}" data-s08-lens="${k}">${l}</button>`).join("")}
            </div>
            <input type="range" id="rngS08Hr" min="6" max="19" step="0.25" value="${s08Hour}" style="margin-top:8px;"/>
          </div>

          <div class="dl-blk">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
              <div class="dl-sub-lbl" style="margin:0;">A、B 方案实时对比</div>
              <button class="dl-chip" id="btnCopyAB">把 A 复制到 B</button>
            </div>
            <table class="dl-ab-table">
              <tr><th>指标</th><th>A</th><th>B</th></tr>
              <tr><td>地面少 ≥1h 日照</td><td>${mA.lostSunM2} m²</td><td>${mB.lostSunM2} m²</td></tr>
              <tr><td>地面多 ≥1h 日照</td><td>${mA.gainSunM2} m²</td><td>${mB.gainSunM2} m²</td></tr>
              <tr><td>立面少 ≥1h</td><td>${mA.lostFac}</td><td>${mB.lostFac}</td></tr>
              <tr><td>最长绕行</td><td>${mA.detourMin}</td><td>${mB.detourMin}</td></tr>
              <tr><td>断开的街道</td><td>${mA.closedM}</td><td>${mB.closedM}</td></tr>
              <tr><td>视线变化</td><td>${mA.viewDelta}</td><td>${mB.viewDelta}</td></tr>
              <tr><td>地面 ≥2h 树荫</td><td>${mA.shadeM2}</td><td>${mB.shadeM2}</td></tr>
            </table>
          </div>
        `;
      }

      panelEl.innerHTML = `
        ${blocksHtml}
        <div class="dl-blk dl-concl-blk">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
            <span class="dl-red-tag">结论</span>
            <span style="font-size:11.5px;color:var(--text-2);">生成数据图表与可放进展板的结论</span>
          </div>
          <button class="pill-btn red" id="btnGenConcl" style="width:100%;justify-content:center;height:34px;">${showConclusions ? "收起图表结论" : "生成结论"}</button>
          ${showConclusions ? `<div id="conclChartBox" style="margin-top:10px;"><canvas id="conclCanvas" width="276" height="165" style="width:100%;border-radius:10px;background:#0d0f14;"></canvas><button class="mtn-pill-ghost" id="btnSendConclToBoard" style="width:100%;margin-top:6px;justify-content:center;height:30px;font-size:11.5px;">📐 将结论卡片放进展板</button></div>` : ""}
        </div>

        ${activeStudy === "flow" ? `<button class="pill-btn red" id="btnExportGif" style="width:100%;justify-content:center;height:36px;">🎞️ 导出人流动态 GIF</button>` : ""}
        <button class="pill-btn red" id="btnSendDlToBoard" style="width:100%;justify-content:center;height:36px;">📐 放进展板 (Boards)</button>
        <button class="pill-btn white" id="btnSavePng" style="width:100%;justify-content:center;height:36px;">🖼️ 保存 2× 高清 PNG</button>
      `;

      if (showConclusions) drawConclusionChart();
      bindPanelEvents();
    }

    function drawConclusionChart() {
      const cc = panelEl.querySelector("#conclCanvas");
      if (!cc) return;
      const x = cc.getContext("2d");
      x.fillStyle = "#0d0f14"; x.fillRect(0, 0, cc.width, cc.height);
      x.fillStyle = "#9ba1ae"; x.font = "600 10.5px Inter, sans-serif";

      if (activeStudy === "see" && s03Iso) {
        x.fillText("各个方向能看多远 (360° 极坐标)", 12, 18);
        const cx = 138, cy = 94, R0 = 62;
        for (const f of [0.33, 0.66, 1]) {
          x.beginPath(); x.arc(cx, cy, R0 * f, 0, Math.PI * 2);
          x.strokeStyle = "rgba(255,255,255,0.22)"; x.lineWidth = 0.8; x.stroke();
        }
        const maxS = Math.max(100, ...s03Iso.sectorMax);
        for (let s = 0; s < 16; s++) {
          const r = (s03Iso.sectorMax[s] / maxS) * R0;
          const a0 = -Math.PI / 2 + (s / 16) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / 16 - 0.04;
          x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, r, a0, a1); x.closePath();
          x.fillStyle = r > R0 * 0.82 ? "#d9382e" : "#c96f5d"; x.fill();
        }
      } else if (activeStudy === "fifteen" && s05Result) {
        x.fillText("从红点到八项日常需求的分钟数", 12, 18);
        s05Result.routes.forEach((r, i) => {
          const bx = 18 + i * 31, bh = Math.min(110, (r.mins / 15) * 110);
          x.fillStyle = r.mins <= s05Thresh ? "#e53935" : "#52525b";
          x.fillRect(bx, 142 - bh, 18, bh);
          x.fillStyle = "#d4d4d8"; x.font = "600 9px sans-serif";
          x.fillText(r.cat.name.slice(0, 2), bx, 156);
        });
      } else {
        x.fillText("关键空间指标分布直方图", 12, 18);
        const bars = activeStudy === "day" && sunHoursCache.size
          ? Array.from(sunHoursCache.values())[0].hist
          : [18, 32, 54, 78, 62, 34];
        const mx = Math.max(1, ...bars);
        bars.forEach((v, i) => {
          const bx = 22 + i * 40, bh = (v / mx) * 105;
          x.fillStyle = "#e53935";
          x.fillRect(bx, 140 - bh, 24, bh);
          x.fillStyle = "#9ba1ae"; x.font = "500 9px monospace";
          x.fillText(`${i * 2}-${i * 2 + 2}h`, bx, 155);
        });
      }
    }

    function bindPanelEvents() {
      const q = sel => panelEl.querySelector(sel);
      panelEl.querySelectorAll("[data-s01-sn]").forEach(b => b.onclick = () => { s01Season = b.dataset.s01Sn; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s01-hr]").forEach(b => b.onclick = () => {
        s01Hour = parseFloat(b.dataset.s01Hr); s01Mode = "live"; s01Playing = false;
        renderTimeline(); renderPanel(); draw();
      });
      panelEl.querySelectorAll("[data-s01-mode]").forEach(b => b.onclick = () => { s01Mode = b.dataset.s01Mode; renderTimeline(); resize(); renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s01-wd]").forEach(b => b.onclick = () => { s01Weekday = b.dataset.s01Wd; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s01-ly]").forEach(c => c.onchange = () => {
        s01Layers[c.dataset.s01Ly] = c.checked;
        if (c.dataset.s01Ly === "shadow") { s01ShadeCacheKey = ""; renderPanel(); }
        draw();
      });

      panelEl.querySelectorAll("[data-s02-lim]").forEach(b => b.onclick = () => {
        s02LimitMin = Number(b.dataset.s02Lim); s02CurrMin = 0.2; s02Finished = false; s02Playing = true; s02ViewMode = "pulse";
        recomputeWalkPulse(); renderTimeline(); renderPanel(); startLoop();
      });
      panelEl.querySelectorAll("[data-s02-vm]").forEach(b => b.onclick = () => {
        s02ViewMode = b.dataset.s02Vm; renderTimeline(); resize(); renderPanel(); draw();
      });
      panelEl.querySelectorAll("[data-s02-pace]").forEach(b => b.onclick = () => { s02Pace = Number(b.dataset.s02Pace); recomputeWalkPulse(); renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s02-spd]").forEach(b => b.onclick = () => { s02Speed = Number(b.dataset.s02Spd); renderPanel(); });
      if (q("#btnS02Play")) q("#btnS02Play").onclick = () => {
        if (s02Finished || s02CurrMin >= s02LimitMin - 0.05) { s02CurrMin = 0.15; s02Finished = false; s02Playing = true; }
        else s02Playing = !s02Playing;
        renderTimeline(); renderPanel(); if (s02Playing) startLoop();
      };

      panelEl.querySelectorAll("[data-s03-v]").forEach(b => b.onclick = () => {
        s03View = b.dataset.s03V;
        if (s03View === "vga" && !s03Vga) s03Vga = DM.computeVgaCanvas(bldgBounds, radiusM, 38);
        renderPanel(); draw();
      });
      if (q("#btnS03Rescan")) q("#btnS03Rescan").onclick = () => { s03View = "point"; triggerIsovist(s03Ox, s03Oy, true); renderPanel(); };

      panelEl.querySelectorAll("[data-s04-tool]").forEach(b => b.onclick = () => { s04Tool = b.dataset.s04Tool; renderPanel(); });
      if (q("#btnS04AddBlk")) q("#btnS04AddBlk").onclick = () => {
        if (s04Blocks.length >= 8) return;
        const ch = String.fromCharCode(65 + s04Blocks.length);
        s04Blocks.push({ id: ch, cx: 45 * (s04Blocks.length % 3), cy: -35 + s04Blocks.length * 18, w: 50, d: 28, ang: 0, floors: 10 });
        s04SelIdx = s04Blocks.length - 1; renderPanel(); draw();
      };
      if (q("#rngS04Fl")) q("#rngS04Fl").oninput = e => { s04Blocks[s04SelIdx].floors = Number(e.target.value); renderPanel(); draw(); };
      if (q("#rngS04Ang")) q("#rngS04Ang").oninput = e => { s04Blocks[s04SelIdx].ang = Number(e.target.value); renderPanel(); draw(); };
      panelEl.querySelectorAll("[data-s04-ly]").forEach(b => b.onclick = () => { s04Layer = b.dataset.s04Ly; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s04-day]").forEach(b => b.onclick = () => { s04Day = b.dataset.s04Day; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s04-sv]").forEach(b => b.onclick = () => { s04SunView = b.dataset.s04Sv; renderPanel(); draw(); });

      panelEl.querySelectorAll("[data-s05-t]").forEach(b => b.onclick = () => { s05Thresh = Number(b.dataset.s05T); recomputeFifteen(); renderPanel(); draw(); });

      panelEl.querySelectorAll("[data-s06-day]").forEach(b => b.onclick = () => { s06Day = b.dataset.s06Day; renderTimeline(); renderPanel(); draw(); });
      if (q("#btnS06Dots")) q("#btnS06Dots").onclick = () => { s06ShowDots = !s06ShowDots; renderPanel(); draw(); };
      panelEl.querySelectorAll("[data-s06-cb]").forEach(b => b.onclick = () => { s06Combo = b.dataset.s06Cb; renderPanel(); draw(); });

      panelEl.querySelectorAll("[data-s07-m]").forEach(b => b.onclick = () => { s07Metric = b.dataset.s07M; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s07-r]").forEach(b => b.onclick = () => { s07Radius = Number(b.dataset.s07R); renderPanel(); draw(); });

      panelEl.querySelectorAll("[data-s08-scn]").forEach(b => b.onclick = () => { s08ScnKey = b.dataset.s08Scn; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s08-tool]").forEach(b => b.onclick = () => { s08Tool = b.dataset.s08Tool; s08ShowHint = false; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s08-lens]").forEach(b => b.onclick = () => { s08Lens = b.dataset.s08Lens; renderPanel(); draw(); });
      panelEl.querySelectorAll("[data-s08-sp]").forEach(b => b.onclick = () => { s08TreeSpecies = b.dataset.s08Sp; renderPanel(); });
      if (q("#btnS08RotL")) q("#btnS08RotL").onclick = () => { s08Cam.yaw -= 0.45; s08ShowHint = false; draw(); };
      if (q("#btnS08RotR")) q("#btnS08RotR").onclick = () => { s08Cam.yaw += 0.45; s08ShowHint = false; draw(); };
      if (q("#btnS08ResetCam")) q("#btnS08ResetCam").onclick = () => { Object.assign(s08Cam, W3D.createCamera(radiusM)); draw(); };
      if (q("#rngS08Fl")) q("#rngS08Fl").oninput = e => { s08Scenarios[s08ScnKey].bldgOverrides[s08SelBldg] = Number(e.target.value); renderPanel(); draw(); };
      if (q("#rngS08Hr")) q("#rngS08Hr").oninput = e => { s08Hour = Number(e.target.value); renderPanel(); draw(); };
      if (q("#btnCopyAB")) q("#btnCopyAB").onclick = () => {
        const A = s08Scenarios.A;
        s08Scenarios.B = {
          bldgOverrides: Object.assign({}, A.bldgOverrides),
          closedEdges: new Set(A.closedEdges),
          newBlocks: A.newBlocks.map(x => Object.assign({}, x)),
          trees: A.trees.map(x => Object.assign({}, x))
        };
        s08ScnKey = "B"; renderPanel(); draw();
      };

      if (q("#btnGenConcl")) q("#btnGenConcl").onclick = () => { showConclusions = !showConclusions; renderPanel(); };
      if (q("#btnSendConclToBoard")) q("#btnSendConclToBoard").onclick = () => {
        const cc = panelEl.querySelector("#conclCanvas");
        if (!cc || typeof NS.sendToBoardsTray !== "function") return;
        const stObj = STUDIES.find(s => s.id === activeStudy) || STUDIES[0];
        NS.sendToBoardsTray({
          key: `dl-concl:${activeStudy}:${cityName}`,
          title: `${stObj.name} · 量化结论`,
          sourceTag: "深度分析结论",
          role: "concept",
          dataUrl: cc.toDataURL("image/png"),
          w: cc.width,
          h: cc.height
        });
      };
      if (q("#btnSendDlToBoard")) q("#btnSendDlToBoard").onclick = () => {
        if (!cvs || typeof NS.sendToBoardsTray !== "function") return;
        const stObj = STUDIES.find(s => s.id === activeStudy) || STUDIES[0];
        const cityShort = (cityName || "").split("·")[0].trim();
        NS.sendToBoardsTray({
          key: `dl:${activeStudy}:${cropShape}:${cityName}`,
          title: `${stObj.name} · ${cityShort}`,
          sourceTag: activeStudy === "whatif" ? "三维素模" : "深度分析",
          role: activeStudy === "whatif" ? "axon" : "analysis",
          dataUrl: cvs.toDataURL("image/png"),
          w: cvs.width,
          h: cvs.height
        });
      };
      if (q("#btnExportGif")) q("#btnExportGif").onclick = async () => {
        const btn = q("#btnExportGif");
        if (!NS.createGifEncoder || btn.disabled) return;
        btn.disabled = true;
        const wasPlaying = s06Playing;
        const savedHr = s06Hour;
        s06Playing = false;
        if (rafId) cancelAnimationFrame(rafId);

        const gifSize = 520;
        const totalFrames = 32;
        const tmpCvs = document.createElement("canvas");
        tmpCvs.width = gifSize; tmpCvs.height = gifSize;
        const tctx = tmpCvs.getContext("2d", { willReadFrequently: true });
        const enc = NS.createGifEncoder(gifSize, gifSize, 11);

        try {
          for (let f = 0; f < totalFrames; f++) {
            s06Hour = 7.0 + (f / totalFrames) * 16.0; // Full active day 07:00 -> 23:00 loop!
            for (let s = 0; s < 4; s++) stepFootfallWalkers(hourlyFootfallFactor(s06Hour, s06Day));
            draw();
            // Crop square center cleanly from 2x Retina canvas onto 520x520 GIF frame
            const srcSide = Math.min(cvs.width, cvs.height);
            const sx = (cvs.width - srcSide) * 0.5, sy = (cvs.height - srcSide) * 0.5;
            tctx.fillStyle = "#ffffff";
            tctx.fillRect(0, 0, gifSize, gifSize);
            tctx.drawImage(cvs, sx, sy, srcSide, srcSide, 0, 0, gifSize, gifSize);
            enc.addFrame(tctx);
            btn.textContent = `⏳ 正在生成 GIF (${f + 1}/${totalFrames})...`;
            if (f % 4 === 3) await new Promise(r => setTimeout(r, 0));
          }
          const blob = enc.finishBlob();
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `landnap_footfall_${s06Day}_${cropShape}.gif`;
          a.click();
          btn.textContent = "✅ GIF 已导出，点击再次生成";
        } catch (err) {
          console.error("GIF export failed:", err);
          btn.textContent = "⚠️ 导出失败，请重试";
        } finally {
          s06Hour = savedHr;
          s06Playing = wasPlaying;
          btn.disabled = false;
          draw();
          if (wasPlaying) startLoop();
          setTimeout(() => { if (btn.isConnected) btn.textContent = "🎞️ 导出人流动态 GIF"; }, 2600);
        }
      };
      if (q("#btnSavePng")) q("#btnSavePng").onclick = () => {
        cvs.toBlob(blob => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `landnap_deep_${activeStudy}_${cropShape}_2xHD.png`;
          a.click();
        });
      };
    }

    // Advance Study 06 Continuous Intersection-Traversing Walkers (MapToNap-Calibrated Pace & Density!)
    function stepFootfallWalkers(hrFac) {
      const activeCnt = Math.max(24, Math.floor(s06Walkers.length * Math.min(1, hrFac * 1.05)));
      for (let i = 0; i < activeCnt; i++) {
        const w = s06Walkers[i];
        const e = roadGraph.edges[w.eIdx];
        if (!e) continue;
        const cong = (s06FlowBase.weights[w.eIdx] * hrFac) / 100;
        const stepM = w.baseSpd / (1 + 0.45 * cong);
        w.t += stepM / Math.max(8, e.len);
        if (w.t >= 1.0) {
          // Cross intersection cleanly onto a connected non-stitch street preferring straight continuation & higher flow!
          const curNode = w.fromA ? e.b : e.a;
          const adj = roadGraph.nodes[curNode] ? roadGraph.nodes[curNode].adj : [];
          let bestNext = null, bestScore = -1;
          for (const aE of adj) {
            if (aE.edgeIdx === w.eIdx) continue;
            const ne = roadGraph.edges[aE.edgeIdx];
            if (!ne || ne.isStitch || Math.hypot(ne.midX, ne.midY) > radiusM * 1.02) continue;
            const dAng = Math.abs(Math.cos(ne.ang - e.ang));
            const sc = (s06FlowBase.weights[aE.edgeIdx] / 100) * 0.65 + dAng * 0.45 + Math.random() * 0.35;
            if (sc > bestScore) { bestScore = sc; bestNext = ne; }
          }
          if (bestNext) {
            w.eIdx = bestNext.idx;
            w.fromA = (bestNext.a === curNode);
            w.t = 0.02;
          } else {
            w.fromA = !w.fromA;
            w.t = 0.02;
          }
        }
      }
    }

    // ========================================================================
    // SILKY 60FPS ANIMATION LOOP (Study 02 Stops & Holds Cleanly at Limit!)
    // ========================================================================
    function startLoop() {
      if (rafId) cancelAnimationFrame(rafId);
      function tick() {
        if (!cvs.isConnected) return;
        let keep = false;
        if (activeStudy === "day" && s01Mode === "live" && s01Playing) {
          s01Hour = (s01Hour + (0.55 / s01Speed)) % 24;
          const rEl = tlEl.querySelector("#tlRange"), lEl = tlEl.querySelector("#tlReadout");
          if (rEl) rEl.value = s01Hour.toFixed(2);
          if (lEl) lEl.textContent = fmtHHMM(s01Hour);
          draw();
          // Refresh live KPI numbers smoothly from actual outdoor ground shadow mask!
          const okEl = panelEl.querySelector("#s01OpenKpi"), skEl = panelEl.querySelector("#s01ShadeKpi");
          if (okEl && skEl) {
            const hrE = s01Hour < 3 ? s01Hour + 24 : s01Hour;
            const oc = venues.filter(v => (s01Hour >= v.cat.open[0] && s01Hour <= v.cat.open[1]) || (hrE >= v.cat.open[0] && hrE <= v.cat.open[1])).length;
            const spNow = scene.sunPos(seasonDecl[s01Season], s01Hour);
            okEl.textContent = oc;
            skEl.textContent = getLiveShadeText(spNow);
          }
          keep = true;
        } else if (activeStudy === "walk" && s02ViewMode === "pulse" && s02Playing && !s02Finished) {
          s02CurrMin = Math.min(s02LimitMin, s02CurrMin + 0.11 * s02Speed);
          const fEl = tlEl.querySelector("#walkProgFill"), tEl = tlEl.querySelector("#walkProgTxt");
          if (fEl) fEl.style.width = ((s02CurrMin / s02LimitMin) * 100).toFixed(1) + "%";
          if (tEl) tEl.textContent = `${s02CurrMin.toFixed(1)} / ${s02LimitMin} 分钟`;
          if (s02CurrMin >= s02LimitMin) {
            // STOP & HOLD cleanly at final state (NO endless reset!)
            s02CurrMin = s02LimitMin;
            s02Finished = true;
            s02Playing = false;
            renderTimeline();
            renderPanel();
            draw();
            return;
          }
          draw(); keep = true;
        } else if (activeStudy === "see" && s03View === "point" && s03Sweep < 1.0) {
          s03Sweep = Math.min(1.0, s03Sweep + 0.028);
          draw(); keep = s03Sweep < 1.0;
        } else if (activeStudy === "fifteen") {
          // Keep Study 05 origin red marker breathing halo smoothly animated at 60fps!
          draw(); keep = true;
        } else if (activeStudy === "flow" && s06Playing) {
          s06Hour = (s06Hour + 0.011) % 24;
          stepFootfallWalkers(hourlyFootfallFactor(s06Hour, s06Day));
          const rEl = tlEl.querySelector("#tlRange"), lEl = tlEl.querySelector("#tlReadout");
          if (rEl) rEl.value = s06Hour.toFixed(2);
          if (lEl) lEl.textContent = fmtHHMM(s06Hour);
          draw(); keep = true;
        }
        if (keep) rafId = requestAnimationFrame(tick);
      }
      rafId = requestAnimationFrame(tick);
    }

    // ========================================================================
    // INTERACTIVE POINTER & WHEEL EVENTS (2D Studies 01–07 + 3D Orbit/Pick Study 08!)
    // ========================================================================
    cvs.addEventListener("contextmenu", e => { if (activeStudy === "whatif") e.preventDefault(); });

    cvs.addEventListener("wheel", e => {
      if (activeStudy !== "whatif") return;
      e.preventDefault();
      const fac = e.deltaY > 0 ? 0.91 : 1.10;
      s08Cam.zoom = Math.max(0.55, Math.min(2.8, s08Cam.zoom * fac));
      s08ShowHint = false;
      draw();
    }, { passive: false });

    cvs.addEventListener("mousedown", e => {
      const r = cvs.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;

      if (activeStudy === "whatif") {
        s08PtrDown = { x: px, y: py, lastX: px, lastY: py, btn: e.button, shift: e.shiftKey, moved: 0 };
        cvs.style.cursor = "grabbing";
        return;
      }

      const g = activeStudy === "walk" ? getGeom(getWalkViewRadiusM()) : activeStudy === "fifteen" ? getGeom(getFifteenViewRadiusM()) : getGeom();
      const [mx, my] = g.c2m(px, py);

      if (activeStudy === "walk" && s02ViewMode === "pulse") {
        s02Ox = mx; s02Oy = my; s02CurrMin = 0.15; s02Finished = false; s02Playing = true;
        recomputeWalkPulse(); renderTimeline(); renderPanel(); startLoop();
      } else if (activeStudy === "see" && s03View === "point") {
        s03Dragging = true; triggerIsovist(mx, my, true); renderPanel();
      } else if (activeStudy === "impact") {
        if (s04Layer === "sun" && s04SunView === "swipe") {
          s04DragMode = "swipe";
          s04SwipeX = Math.max(0.06, Math.min(0.94, (px - (g.cx - g.mapR)) / (g.mapR * 2)));
          draw(); return;
        }
        for (let bi = s04Blocks.length - 1; bi >= 0; bi--) {
          const blk = s04Blocks[bi], pts = getBlockOuter(blk);
          for (let ci = 0; ci < pts.length; ci++) {
            const [vx, vy] = g.m2c(pts[ci][0], pts[ci][1]);
            if (Math.hypot(vx - px, vy - py) < 11) { s04SelIdx = bi; s04DragMode = "corner"; return; }
          }
          if (Math.hypot(mx - blk.cx, my - blk.cy) < Math.max(blk.w, blk.d) * 0.55) {
            s04SelIdx = bi; s04DragMode = "move"; renderPanel(); draw(); return;
          }
        }
        if (s04Blocks[s04SelIdx]) { s04Blocks[s04SelIdx].cx = mx; s04Blocks[s04SelIdx].cy = my; s04DragMode = "move"; renderPanel(); draw(); }
      } else if (activeStudy === "fifteen") {
        s05Ox = mx; s05Oy = my; recomputeFifteen(); renderPanel(); draw();
      } else if (activeStudy === "flow") {
        s06Ox = mx; s06Oy = my; draw();
      } else if (activeStudy === "syntax") {
        let bestE = -1, bestD = 28;
        for (let i = 0; i < syntaxGraph.edges.length; i++) {
          if (syntaxGraph.edges[i].isStitch) continue;
          const d = Math.hypot(syntaxGraph.edges[i].midX - mx, syntaxGraph.edges[i].midY - my);
          if (d < bestD) { bestD = d; bestE = i; }
        }
        s07SelEdge = bestE; renderPanel(); draw();
      }
    });

    window.addEventListener("mousemove", e => {
      if (!cvs.isConnected) return;
      const r = cvs.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;

      if (activeStudy === "whatif") {
        if (s08PtrDown) {
          const dx = px - s08PtrDown.lastX, dy = py - s08PtrDown.lastY;
          s08PtrDown.moved += Math.hypot(dx, dy);
          s08PtrDown.lastX = px; s08PtrDown.lastY = py;
          if (s08PtrDown.moved > 3) {
            s08ShowHint = false;
            if (s08PtrDown.shift || s08PtrDown.btn === 2) {
              // Pan camera along ground plane matching right-handed +X East / -Y North camera basis
              const panScale = 0.85 / s08Cam.zoom;
              const cy = Math.cos(s08Cam.yaw), sy = Math.sin(s08Cam.yaw);
              s08Cam.panX -= (dx * cy - dy * sy) * panScale;
              s08Cam.panY -= (-dx * sy - dy * cy) * panScale;
            } else {
              // 360° Orbit + Pitch Tilt!
              s08Cam.yaw += dx * 0.0085;
              s08Cam.pitch = Math.max(0.32, Math.min(1.46, s08Cam.pitch + dy * 0.0075));
            }
            draw();
          }
          return;
        }
        // Live Hover Highlight on 3D Clay Buildings!
        if (s08Tool === "bld" && px >= 0 && px <= cssW && py >= 0 && py <= cssH) {
          const hIdx = W3D.pickBuildingFromCache(s08HitCache, px, py);
          if (hIdx !== s08HoverBldg) {
            s08HoverBldg = hIdx;
            cvs.style.cursor = hIdx >= 0 ? "pointer" : "grab";
            draw();
          }
        }
        return;
      }

      const g = getGeom();
      const [mx, my] = g.c2m(px, py);
      if (s03Dragging && activeStudy === "see") {
        triggerIsovist(mx, my, false); draw();
      } else if (s04DragMode && activeStudy === "impact") {
        if (s04DragMode === "swipe") {
          s04SwipeX = Math.max(0.06, Math.min(0.94, (px - (g.cx - g.mapR)) / (g.mapR * 2)));
          draw();
        } else if (s04DragMode === "move" && s04Blocks[s04SelIdx]) {
          s04Blocks[s04SelIdx].cx = mx; s04Blocks[s04SelIdx].cy = my; draw();
        } else if (s04DragMode === "corner" && s04Blocks[s04SelIdx]) {
          const b = s04Blocks[s04SelIdx];
          b.w = Math.max(18, Math.min(180, Math.abs(mx - b.cx) * 2));
          b.d = Math.max(14, Math.min(140, Math.abs(my - b.cy) * 2));
          draw();
        }
      }
    }, { signal: sig });

    window.addEventListener("mouseup", e => {
      if (!cvs.isConnected) return;
      if (activeStudy === "whatif" && s08PtrDown) {
        const wasClick = s08PtrDown.moved < 5;
        const clickX = s08PtrDown.x, clickY = s08PtrDown.y;
        s08PtrDown = null;
        cvs.style.cursor = "grab";
        if (wasClick) {
          s08ShowHint = false;
          const sc = s08Scenarios[s08ScnKey];
          if (s08Tool === "bld") {
            let hit = W3D.pickBuildingFromCache(s08HitCache, clickX, clickY);
            if (hit < 0 && s08LastCamMath) {
              const [gx, gy] = s08LastCamMath.screenToGround(clickX, clickY);
              let bestD = 38;
              for (let i = 0; i < scene.buildings.length; i++) {
                const d = Math.hypot(scene.buildings[i].cx - gx, scene.buildings[i].cy - gy);
                if (d < bestD) { bestD = d; hit = i; }
              }
            }
            s08SelBldg = hit;
            renderPanel(); draw();
          } else if (s08LastCamMath) {
            const [gx, gy] = s08LastCamMath.screenToGround(clickX, clickY);
            if (s08Tool === "road") {
              let bestE = -1, bestD = 30;
              for (let i = 0; i < roadGraph.edges.length; i++) {
                if (roadGraph.edges[i].isStitch) continue;
                const d = Math.hypot(roadGraph.edges[i].midX - gx, roadGraph.edges[i].midY - gy);
                if (d < bestD) { bestD = d; bestE = i; }
              }
              if (bestE >= 0) {
                if (sc.closedEdges.has(bestE)) sc.closedEdges.delete(bestE); else sc.closedEdges.add(bestE);
                renderPanel(); draw();
              }
            } else if (s08Tool === "block") {
              sc.newBlocks.push({ cx: gx, cy: gy, w: 46, d: 28, ang: 0, floors: 9 });
              renderPanel(); draw();
            } else if (s08Tool === "tree") {
              const concreteSpecies = ["圆冠", "针叶", "白桦", "柱形", "开花", "垂柳"];
              const resolvedSp = s08TreeSpecies === "混合"
                ? concreteSpecies[sc.trees.length % concreteSpecies.length]
                : s08TreeSpecies;
              const radVar = s08TreeSpecies === "混合" ? (8.6 + (sc.trees.length % 4) * 0.9) : 9.8;
              sc.trees.push({ x: gx, y: gy, r: radVar, sp: resolvedSp });
              renderPanel(); draw();
            }
          }
        }
        return;
      }
      if (s03Dragging) { s03Dragging = false; renderPanel(); }
      if (s04DragMode) { s04DragMode = null; renderPanel(); }
    }, { signal: sig });

    // Top Study Tabs + Circle/Square Crop + Grain + HD Satellite Toggle (Instant 0ms Red Ring Paint!)
    host.querySelectorAll("[data-study]").forEach(btn => {
      btn.onclick = () => {
        if (rafId) cancelAnimationFrame(rafId);
        activeStudy = btn.dataset.study;
        uiState.activeStudy = activeStudy;
        showConclusions = false;
        cvs.style.cursor = activeStudy === "whatif" ? "grab" : "crosshair";
        host.querySelectorAll("[data-study]").forEach(b => b.classList.toggle("active", b === btn));
        if (activeStudy === "walk") {
          s02CurrMin = 0.25; s02Finished = false; s02Playing = true; s02ViewMode = "pulse";
        }
        renderTimeline();
        requestAnimationFrame(() => {
          if (activeStudy === "walk" && !s02GraphRes) recomputeWalkPulse();
          if (activeStudy === "see") triggerIsovist(s03Ox, s03Oy, true);
          if (activeStudy === "fifteen" && !s05Result) recomputeFifteen();
          resize();
          renderPanel();
          draw();
          startLoop();
        });
      };
    });

    host.querySelectorAll("[data-dl-shape]").forEach(btn => {
      btn.onclick = () => {
        cropShape = btn.dataset.dlShape;
        uiState.cropShape = cropShape;
        host.querySelectorAll("[data-dl-shape]").forEach(b => b.classList.toggle("active", b === btn));
        draw();
      };
    });

    host.querySelectorAll("[data-dl-base]").forEach(btn => {
      btn.onclick = () => {
        baseLayer = btn.dataset.dlBase;
        uiState.baseLayer = baseLayer;
        host.querySelectorAll("[data-dl-base]").forEach(b => b.classList.toggle("active", b === btn));
        draw();
      };
    });

    const btnGrain = host.querySelector("#btnDlGrain");
    btnGrain.onclick = () => {
      grainOn = !grainOn;
      uiState.grainOn = grainOn;
      btnGrain.textContent = grainOn ? "噪点：开" : "噪点：关";
      btnGrain.classList.toggle("dl-chip-on", grainOn);
      draw();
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

    cvs.style.cursor = activeStudy === "whatif" ? "grab" : "crosshair";
    renderTimeline();
    renderPanel();
    setTimeout(() => { resize(); startLoop(); }, 35);
    window.addEventListener("resize", resize, { signal: sig });
  };
})(window.LandNap);
