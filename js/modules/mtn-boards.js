window.LandNap = window.LandNap || {};

(function (NS) {
  // ============================================================================
  // STAGE 03 · BOARDS MASTER SEMANTIC LAYOUT ENGINE
  // Faithful MapToNap 4-Step Workflow + Award-Winning Narrative Layering
  // ============================================================================

  const STORAGE_KEY = "landnap_boards_v1";
  const IDB_NAME = "landnap_boards_db";
  const IDB_STORE = "kv";

  function openBoardsIdb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("no idb")); return; }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openBoardsIdb();
      return await new Promise(resolve => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const r = tx.objectStore(IDB_STORE).get(key);
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      });
    } catch { return null; }
  }

  async function idbSet(key, val) {
    try {
      const db = await openBoardsIdb();
      return await new Promise(resolve => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch { return false; }
  }

  const ROLES = [
    { id: "hero", name: "主图", hint: "主效果图，放在第一张板且面积主导，建立 3 秒视觉锚点" },
    { id: "render", name: "效果图", hint: "透视渲染或节点效果，自动匹配网格主次节奏" },
    { id: "photo", name: "照片", hint: "现状场地照片或实体手工模型，融入叙事节奏" },
    { id: "plan", name: "平面", hint: "总平面与分层平面，等高并排、严禁裁切变形" },
    { id: "section", name: "剖立面", hint: "剖面与立面同宽叠放，完整保留长条尺度比例" },
    { id: "axon", name: "轴测", hint: "3D 素模与爆炸轴测，小而等大或中心破框聚焦" },
    { id: "analysis", name: "场地分析", hint: "2D 与 01–08 空间图解，支持去白底正片叠底叠加" },
    { id: "concept", name: "概念图", hint: "推导分镜、结论图表与气泡图，放在图纸旁侧引导阅读" },
    { id: "gis", name: "GIS 专题", hint: "预留高程、坡度、缓冲与热力等 GIS 专题图层通道" }
  ];

  const VISUAL_STYLES = {
    swiss: {
      id: "swiss", name: "瑞士网格", bg: "#FFFFFF", bg2: "#F8FAFC", ink: "#111318", muted: "#64748B",
      radius: 0, cardBorder: "none", cardShadow: false, marginScale: 1.0, showGridMarks: true
    },
    bleed: {
      id: "bleed", name: "满版出血", bg: "#FAFAFA", bg2: "#F1F5F9", ink: "#0F172A", muted: "#475569",
      radius: 0, cardBorder: "none", cardShadow: false, marginScale: 0.62, showGridMarks: false
    },
    atmosphere: {
      id: "atmosphere", name: "氛围", bg: "#FAF7F2", bg2: "#EFE8DC", ink: "#292524", muted: "#78716C",
      radius: 6, cardBorder: "none", cardShadow: true, marginScale: 1.05, showGridMarks: false
    },
    mono: {
      id: "mono", name: "单色", bg: "#F4F5F6", bg2: "#E5E7EB", ink: "#111111", muted: "#52525B",
      radius: 0, cardBorder: "hairline", cardShadow: false, marginScale: 1.0, forceGrade: "silver_bw"
    },
    soft: {
      id: "soft", name: "柔和", bg: "#F7F8FA", bg2: "#EDEFF5", ink: "#1E293B", muted: "#64748B",
      radius: 14, cardBorder: "none", cardShadow: true, marginScale: 1.08, showGridMarks: false
    },
    night: {
      id: "night", name: "夜色", bg: "#0E1117", bg2: "#161B26", ink: "#F8FAFC", muted: "#94A3B8",
      radius: 4, cardBorder: "hairlineDark", cardShadow: false, marginScale: 1.0, isDark: true
    },
    hairline: {
      id: "hairline", name: "细线框", bg: "#FFFFFF", bg2: "#F9FAFB", ink: "#111318", muted: "#6B7280",
      radius: 0, cardBorder: "hairline", cardShadow: false, marginScale: 1.0, showGridMarks: true
    },
    rounded: {
      id: "rounded", name: "圆润", bg: "#FFFFFF", bg2: "#F4F4F5", ink: "#18181B", muted: "#71717A",
      radius: 22, cardBorder: "none", cardShadow: true, marginScale: 1.02, showGridMarks: false
    }
  };

  const COLOR_GRADES = [
    { id: "balanced", name: "原色均衡", bright: 1.0, contrast: 1.04, sat: 1.0, tint: null, tintAlpha: 0 },
    { id: "arch_gray", name: "建筑高级灰", bright: 1.01, contrast: 1.08, sat: 0.62, tint: "#64748b", tintAlpha: 0.06 },
    { id: "warm_paper", name: "暖米人文", bright: 1.02, contrast: 1.02, sat: 0.78, tint: "#d9b382", tintAlpha: 0.14 },
    { id: "nordic_cool", name: "冷峻北欧", bright: 1.02, contrast: 1.08, sat: 0.72, tint: "#6088a8", tintAlpha: 0.11 },
    { id: "eco_sage", name: "生态青绿", bright: 1.0, contrast: 1.04, sat: 0.82, tint: "#4a8c72", tintAlpha: 0.10 },
    { id: "silver_bw", name: "黑白银盐", bright: 1.03, contrast: 1.18, sat: 0.0, tint: null, tintAlpha: 0 }
  ];

  const ACCENT_SWATCHES = [
    { id: "auto", label: "自动", color: null },
    { id: "vermilion", label: "朱砂红", color: "#E8413A" },
    { id: "terracotta", label: "陶土橙", color: "#B4532A" },
    { id: "magenta", label: "洋红", color: "#C2185B" },
    { id: "klein", label: "克莱因蓝", color: "#1F4E9C" },
    { id: "forest", label: "森绿", color: "#2E6B4F" },
    { id: "obsidian", label: "墨黑", color: "#111111" }
  ];

  const FONT_CHOICES = [
    { id: "Inter", label: "Inter", css: "'Inter', 'Noto Sans SC', 'PingFang SC', sans-serif" },
    { id: "Archivo", label: "Archivo", css: "'Archivo', 'Inter', 'Noto Sans SC', sans-serif" },
    { id: "Oswald", label: "Oswald", css: "'Oswald', 'Inter', 'Noto Sans SC', sans-serif" },
    { id: "Mono", label: "Mono", css: "'JetBrains Mono', 'Noto Sans SC', monospace" },
    { id: "Fraunces", label: "Fraunces", css: "'Fraunces', 'Noto Serif SC', Georgia, serif" },
    { id: "Playfair", label: "Playfair", css: "'Playfair Display', 'Noto Serif SC', Georgia, serif" }
  ];

  const CORNER_MODES = [
    { id: "auto", name: "跟随风格" },
    { id: "sharp", name: "直角" },
    { id: "sm", name: "小圆角" },
    { id: "lg", name: "大圆角" }
  ];

  const GRADIENT_MODES = [
    { id: "auto", name: "跟随风格" },
    { id: "none", name: "无" },
    { id: "hero_fade", name: "主图渐隐" },
    { id: "bg_grad", name: "背景渐变" }
  ];

  const BLEND_MODES = [
    { id: "source-over", name: "正常" },
    { id: "multiply", name: "正片叠底" },
    { id: "screen", name: "滤色" },
    { id: "overlay", name: "叠加" }
  ];

  const FADE_DIRS = [
    { id: "none", name: "无" },
    { id: "top", name: "上淡隐" },
    { id: "bottom", name: "下淡隐" },
    { id: "left", name: "左淡隐" },
    { id: "right", name: "右淡隐" },
    { id: "radial", name: "径向羽化" }
  ];

  // ============================================================================
  // SHARED STAGING TRAY STORE & SVG -> PNG CONVERTER
  // ============================================================================
  const store = (NS.BOARD_STORE = NS.BOARD_STORE || {
    tray: [],
    imgCache: new Map(),
    toastEl: null,
    onTrayChange: null,
    onOpenBoards: null
  });

  function updateRailBadge() {
    const badge = document.getElementById("boardsTrayBadge");
    if (!badge) return;
    const n = store.tray.length;
    if (n > 0) {
      badge.textContent = String(n);
      badge.style.display = "inline-flex";
    } else {
      badge.style.display = "none";
    }
  }

  function showTrayToast(title) {
    if (store.toastEl && store.toastEl.isConnected) store.toastEl.remove();
    const div = document.createElement("div");
    div.className = "bd-toast";
    div.innerHTML = `
      <span>✓ 已放入展板等候区 <strong style="color:#fff;">「${escapeHtml(title)}」</strong></span>
      <button class="bd-toast-go" type="button">前往 Boards →</button>
    `;
    div.querySelector(".bd-toast-go").onclick = () => {
      div.remove();
      const railBtn = document.getElementById("railBoardsBtn");
      if (railBtn) railBtn.click();
    };
    document.body.appendChild(div);
    store.toastEl = div;
    setTimeout(() => {
      if (div.isConnected) div.remove();
    }, 3200);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadImageEl(src) {
    if (!src) return Promise.reject(new Error("Empty image source"));
    const cached = store.imgCache.get(src);
    if (cached && cached.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith("data:") && !src.startsWith("blob:")) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => {
        store.imgCache.set(src, img);
        resolve(img);
      };
      img.onerror = e => reject(e);
      img.src = src;
    });
  }

  async function svgStringToPngDataUrl(svgString, maxDim = 1500) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, "image/svg+xml");
    const svgEl = doc.documentElement;
    let w = parseFloat(svgEl.getAttribute("width") || "0");
    let h = parseFloat(svgEl.getAttribute("height") || "0");
    if ((!w || !h) && svgEl.getAttribute("viewBox")) {
      const vb = svgEl.getAttribute("viewBox").trim().split(/[\s,]+/).map(Number);
      if (vb.length === 4) { w = vb[2]; h = vb[3]; }
    }
    w = w || 1000;
    h = h || 1200;
    const scale = maxDim / Math.max(w, h);
    const outW = Math.round(w * scale);
    const outH = Math.round(h * scale);

    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageEl(url);
      const cvs = document.createElement("canvas");
      cvs.width = outW;
      cvs.height = outH;
      const ctx = cvs.getContext("2d");
      ctx.drawImage(img, 0, 0, outW, outH);
      return { dataUrl: cvs.toDataURL("image/png"), w: outW, h: outH };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function guessRoleFromMeta(title, rawRole) {
    if (rawRole && ROLES.some(r => r.id === rawRole)) return rawRole;
    const s = String(title || "").toLowerCase();
    if (/主图|hero|鸟瞰|封面/.test(s)) return "hero";
    if (/平|plan/.test(s)) return "plan";
    if (/剖|立面|section|elev/.test(s)) return "section";
    if (/轴测|素模|what if|whatif|axon|mass/.test(s)) return "axon";
    if (/gis|高程|坡度|坡向|缓冲|热力|dem/.test(s)) return "gis";
    if (/结论|概念|推导|气泡|diagram|concept/.test(s)) return "concept";
    if (/效果|透视|render/.test(s)) return "render";
    if (/照片|实景|photo/.test(s)) return "photo";
    return "analysis";
  }

  async function sendToBoardsTray(payload) {
    const uid = payload.uid || `${payload.id || "item"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let dataUrl = payload.dataUrl || "";
    let w = payload.w || 0;
    let h = payload.h || 0;

    if (!dataUrl && payload.svgString) {
      const res = await svgStringToPngDataUrl(payload.svgString, 1500);
      dataUrl = res.dataUrl;
      w = res.w;
      h = res.h;
    } else if (dataUrl && (!w || !h)) {
      try {
        const im = await loadImageEl(dataUrl);
        w = im.naturalWidth || 1200;
        h = im.naturalHeight || 900;
      } catch (_e) {
        w = 1200;
        h = 900;
      }
    }
    if (!dataUrl) return null;
    await loadImageEl(dataUrl).catch(() => {});

    const title = String(payload.title || "分析图").trim();
    const role = guessRoleFromMeta(title, payload.role);
    const sourceTag = payload.sourceTag || "工作区";
    const dedupKey = payload.key || `${sourceTag}:${title}`;

    const entry = { uid, key: dedupKey, title, sourceTag, role, dataUrl, w, h, createdAt: Date.now() };
    const existingIdx = store.tray.findIndex(x => x.key === dedupKey);
    if (existingIdx >= 0) {
      store.tray[existingIdx] = entry;
    } else {
      store.tray.unshift(entry);
    }

    updateRailBadge();
    if (!payload.silent) showTrayToast(title);
    if (typeof store.onTrayChange === "function") store.onTrayChange();
    return entry;
  }

  NS.sendToBoardsTray = sendToBoardsTray;
  NS.svgStringToPngDataUrl = svgStringToPngDataUrl;

  // Generate a crisp architectural hero cover graphic if the user wants a turnkey sample deck without local photos yet
  function buildGeneratedSiteCoverDataUrl(scene, cityShort) {
    const cvs = document.createElement("canvas");
    cvs.width = 1600;
    cvs.height = 1000;
    const x = cvs.getContext("2d");

    const bg = x.createLinearGradient(0, 0, 1600, 1000);
    bg.addColorStop(0, "#1c222d");
    bg.addColorStop(0.55, "#2b3445");
    bg.addColorStop(1, "#3f444e");
    x.fillStyle = bg;
    x.fillRect(0, 0, 1600, 1000);

    // Subtle twilight horizon warmth
    const sun = x.createRadialGradient(1180, 320, 40, 1180, 320, 760);
    sun.addColorStop(0, "rgba(244, 185, 130, 0.34)");
    sun.addColorStop(0.5, "rgba(232, 65, 58, 0.10)");
    sun.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = sun;
    x.fillRect(0, 0, 1600, 1000);

    // Draw isometric simplified site massing from real scene buildings
    const bldgs = (scene && scene.buildings) ? scene.buildings.slice(0, 220) : [];
    const rM = (scene && scene.meta && scene.meta.radius) || 600;
    const iso = (mx, my, mz = 0) => {
      const ca = Math.cos(-0.62), sa = Math.sin(-0.62);
      const sc = 920 / rM;
      return [800 + (mx * ca - my * sa) * sc, 560 + (mx * sa + my * ca) * sc * 0.48 - mz * sc * 1.45];
    };

    // Road lines faintly
    if (scene && scene.roads) {
      x.strokeStyle = "rgba(255,255,255,0.12)";
      x.lineWidth = 1.6;
      for (const rd of scene.roads.slice(0, 280)) {
        if (!rd.pts || rd.pts.length < 2) continue;
        x.beginPath();
        rd.pts.forEach((p, idx) => {
          const [sx, sy] = iso(p[0], p[1], 0);
          if (idx === 0) x.moveTo(sx, sy); else x.lineTo(sx, sy);
        });
        x.stroke();
      }
    }

    // Water ribbons
    if (scene && scene.waterPolys) {
      x.fillStyle = "rgba(74, 128, 178, 0.35)";
      for (const wp of scene.waterPolys) {
        if (!wp.outer || wp.outer.length < 3) continue;
        x.beginPath();
        wp.outer.forEach((p, idx) => {
          const [sx, sy] = iso(p[0], p[1], 0);
          if (idx === 0) x.moveTo(sx, sy); else x.lineTo(sx, sy);
        });
        x.closePath();
        x.fill();
      }
    }

    // Extruded massing silhouettes sorted back-to-front
    const sorted = bldgs.slice().sort((a, b) => (a.cx + a.cy) - (b.cx + b.cy));
    for (let bi = 0; bi < sorted.length; bi++) {
      const b = sorted[bi];
      if (!b.outer || b.outer.length < 3) continue;
      const d = Math.hypot(b.cx, b.cy);
      if (d > rM * 0.85) continue;
      const h = Math.max(4, Math.min(48, b.height || 10));
      const top = b.outer.map(p => iso(p[0], p[1], h));
      const bot = b.outer.map(p => iso(p[0], p[1], 0));
      const isCore = d < rM * 0.24;
      x.fillStyle = isCore ? "rgba(232, 85, 72, 0.82)" : "rgba(226, 232, 240, 0.22)";
      x.strokeStyle = isCore ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.22)";
      x.lineWidth = 0.8;
      for (let i = 0; i < b.outer.length; i++) {
        const j = (i + 1) % b.outer.length;
        x.beginPath();
        x.moveTo(bot[i][0], bot[i][1]);
        x.lineTo(bot[j][0], bot[j][1]);
        x.lineTo(top[j][0], top[j][1]);
        x.lineTo(top[i][0], top[i][1]);
        x.closePath();
        x.fill();
      }
      x.fillStyle = isCore ? "#f26b63" : "rgba(241, 245, 249, 0.34)";
      x.beginPath();
      top.forEach((p, idx) => (idx === 0 ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1])));
      x.closePath();
      x.fill();
      x.stroke();
    }

    // Ground horizon reflection sheen
    const refl = x.createLinearGradient(0, 680, 0, 1000);
    refl.addColorStop(0, "rgba(18, 22, 30, 0)");
    refl.addColorStop(1, "rgba(10, 12, 18, 0.72)");
    x.fillStyle = refl;
    x.fillRect(0, 680, 1600, 320);

    // Subtle editorial badge
    x.fillStyle = "rgba(255,255,255,0.78)";
    x.font = "700 22px 'JetBrains Mono', monospace";
    x.fillText(`SITE CONTEXT MASSING · ${String(cityShort || "SITE").toUpperCase()}`, 72, 926);

    return cvs.toDataURL("image/png");
  }

  // Extract a dominant curated accent color from an image dataUrl
  function sampleAccentColorFromImage(img) {
    try {
      const c = document.createElement("canvas");
      c.width = 48;
      c.height = 48;
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0, 48, 48);
      const data = x.getImageData(0, 0, 48, 48).data;
      let rSum = 0, gSum = 0, bSum = 0, wtSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (sat > 0.22 && luma > 35 && luma < 215) {
          const w = sat * 2;
          rSum += r * w; gSum += g * w; bSum += b * w; wtSum += w;
        }
      }
      if (wtSum > 2) {
        const rr = Math.round(rSum / wtSum), gg = Math.round(gSum / wtSum), bb = Math.round(bSum / wtSum);
        return "#" + [rr, gg, bb].map(v => v.toString(16).padStart(2, "0")).join("");
      }
    } catch (_e) {}
    return "#3c689e";
  }

  // ============================================================================
  // LOGICAL BOARD DIMENSIONS & GRID SNAPPING
  // ============================================================================
  function getLogicalBoardSize(paper, orientation) {
    if (paper === "s169") {
      return orientation === "portrait" ? { w: 788, h: 1400 } : { w: 1400, h: 788 };
    }
    // ISO A-series (1 : 1.4142) at clean 1400px baseline for consistent typography
    return orientation === "portrait" ? { w: 990, h: 1400 } : { w: 1400, h: 990 };
  }

  // ============================================================================
  // MASTER NARRATIVE AUTO-LAYOUT GENERATOR (16 SCHEMES, 6 ARCHETYPES)
  // ============================================================================
  function sortAssetsByRole(assets) {
    const prio = { hero: 0, render: 1, axon: 2, photo: 3, plan: 4, section: 5, gis: 6, analysis: 7, concept: 8 };
    return assets.slice().sort((a, b) => (prio[a.role] ?? 5) - (prio[b.role] ?? 5));
  }

  function partitionAssetsIntoBoards(assets, boardCount) {
    const sorted = sortAssetsByRole(assets);
    const buckets = Array.from({ length: boardCount }, () => []);
    if (boardCount === 1) {
      buckets[0] = sorted;
      return buckets;
    }

    // Board 0: primary hero + concept/analysis/gis context first
    const hero = sorted.find(a => a.role === "hero") || sorted[0];
    const used = new Set();
    if (hero) { buckets[0].push(hero); used.add(hero.uid); }

    const remaining = sorted.filter(a => !used.has(a.uid));
    // Group technical plans/sections on board 1+ if multi-board
    if (boardCount >= 2) {
      const targetPerBoard = Math.max(1, Math.ceil(sorted.length / boardCount));
      const narratives = remaining.filter(a => ["analysis", "concept", "gis", "axon"].includes(a.role));
      const visualsAndTech = remaining.filter(a => !["analysis", "concept", "gis", "axon"].includes(a.role));

      for (const it of narratives) {
        if (buckets[0].length < targetPerBoard + 1) {
          buckets[0].push(it);
          used.add(it.uid);
        }
      }
      const rest = sorted.filter(a => !used.has(a.uid));
      let bi = 1;
      for (const it of rest) {
        if (buckets[bi].length >= Math.ceil(rest.length / (boardCount - 1)) + (bi === 1 ? 0 : 0) && bi < boardCount - 1) {
          bi++;
        }
        buckets[bi].push(it);
      }
      // Guarantee no empty board
      for (let k = 0; k < boardCount; k++) {
        if (buckets[k].length === 0) {
          const donor = buckets.find(b => b.length > 1);
          if (donor) buckets[k].push(donor.pop());
        }
      }
    }
    return buckets;
  }

  function makeBoardItem(asset, boardIdx, opts) {
    const isTech = asset.role === "plan" || asset.role === "section";
    const isLineDiagram = ["plan", "section", "analysis", "concept", "gis", "axon"].includes(asset.role);
    return {
      id: `bi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      assetUid: asset.uid,
      boardIdx,
      x: opts.x,
      y: opts.y,
      w: Math.max(48, opts.w),
      h: Math.max(48, opts.h),
      z: opts.z ?? 1,
      fitMode: opts.fitMode || (isTech ? "contain" : "cover"),
      shape: opts.shape || "auto", // auto | rect | rounded | circle
      blend: opts.blend || "source-over",
      opacity: opts.opacity ?? 1.0,
      fade: opts.fade || "none",
      fadeStrength: opts.fadeStrength ?? 0.55,
      cropZoom: opts.cropZoom ?? 1.0,
      cropX: opts.cropX ?? 0.5,
      cropY: opts.cropY ?? 0.5,
      brightness: opts.brightness ?? 1.0,
      contrast: opts.contrast ?? 1.0,
      saturate: opts.saturate ?? 1.0,
      warmth: opts.warmth ?? 0,
      brightenAuto: isLineDiagram,
      showCaption: opts.showCaption !== false
    };
  }

  function gridSliceItems(assets, boardIdx, box, cols, gap, extraOptsFn) {
    if (!assets.length) return [];
    const n = assets.length;
    const c = Math.max(1, Math.min(cols, n));
    const rows = Math.ceil(n / c);
    const cellW = (box.w - gap * (c - 1)) / c;
    const cellH = (box.h - gap * (rows - 1)) / rows;
    const out = [];
    assets.forEach((asset, idx) => {
      const r = Math.floor(idx / c);
      const col = idx % c;
      const baseOpts = {
        x: box.x + col * (cellW + gap),
        y: box.y + r * (cellH + gap),
        w: cellW,
        h: cellH,
        z: 2 + idx
      };
      const ex = typeof extraOptsFn === "function" ? extraOptsFn(asset, idx, baseOpts) : {};
      out.push(makeBoardItem(asset, boardIdx, Object.assign(baseOpts, ex)));
    });
    return out;
  }

  // Archetype layout implementations for a single board given its bucket
  function buildSingleBoardLayout(schemeIdx, bucket, boardIdx, W, H, paper, orientation) {
    const items = [];
    if (!bucket.length) return items;

    const padX = Math.round(W * 0.048);
    const headerH = Math.round(H * 0.095);
    const footerH = Math.round(H * 0.042);
    const cX = padX;
    const cY = padX + headerH;
    const cW = W - padX * 2;
    const cH = H - cY - footerH - Math.round(padX * 0.6);
    const gap = Math.round(Math.min(W, H) * 0.016);

    const hero = bucket[0];
    const rest = bucket.slice(1);
    const isPort = H > W;

    switch (schemeIdx) {
      case 0: {
        // 01 · 留白淡显叠层 (隈研吾 / SANAA): asymmetric off-center hero with bottom fade + 28% whitespace + multiply diagrams
        const heroW = isPort ? cW * 0.86 : cW * 0.64;
        const heroH = isPort ? cH * 0.56 : cH * 0.82;
        items.push(makeBoardItem(hero, boardIdx, {
          x: cX + (isPort ? cW * 0.14 : 0),
          y: cY + (isPort ? 0 : cH * 0.04),
          w: heroW,
          h: heroH,
          z: 1,
          fade: "bottom",
          fadeStrength: 0.52,
          opacity: 0.94
        }));
        if (rest.length) {
          const strip = {
            x: cX,
            y: isPort ? cY + heroH * 0.72 : cY + heroH * 0.54,
            w: isPort ? cW : cW * 0.62,
            h: isPort ? cH - heroH * 0.72 : cH * 0.44
          };
          if (!isPort) strip.x = cX + cW * 0.38;
          items.push(...gridSliceItems(rest, boardIdx, strip, Math.min(4, rest.length), gap, (a, idx) => ({
            z: 5 + idx,
            blend: ["analysis", "concept", "plan", "section", "gis"].includes(a.role) ? "multiply" : "source-over",
            opacity: 0.96
          })));
        }
        break;
      }
      case 1: {
        // 02 · 生态叙事叠图 (ASLA / Sasaki): washed low-opacity hero backdrop + crisp layered analysis strip
        items.push(makeBoardItem(hero, boardIdx, {
          x: cX,
          y: cY,
          w: cW,
          h: cH * 0.76,
          z: 1,
          opacity: 0.34,
          fade: "bottom",
          fadeStrength: 0.68,
          saturate: 0.78
        }));
        if (rest.length) {
          const topBox = { x: cX + cW * 0.04, y: cY + cH * 0.10, w: cW * 0.92, h: cH * 0.86 };
          items.push(...gridSliceItems(rest, boardIdx, topBox, isPort ? 2 : Math.min(3, rest.length), gap * 1.2, (a, idx) => ({
            z: 4 + idx,
            blend: ["analysis", "concept", "plan"].includes(a.role) ? "multiply" : "source-over"
          })));
        }
        break;
      }
      case 2: {
        // 03 · 分镜因果叙事 (BIG Storyboard): top evolution strip -> hero climax at bottom
        if (rest.length) {
          const stripH = cH * 0.31;
          items.push(...gridSliceItems(rest, boardIdx, { x: cX, y: cY, w: cW, h: stripH }, Math.min(5, rest.length), gap));
          items.push(makeBoardItem(hero, boardIdx, {
            x: cX, y: cY + stripH + gap, w: cW, h: cH - stripH - gap, z: 2, fade: "top", fadeStrength: 0.25
          }));
        } else {
          items.push(makeBoardItem(hero, boardIdx, { x: cX, y: cY, w: cW, h: cH, z: 2 }));
        }
        break;
      }
      case 3: {
        // 04 · 杂志跨页张力 (OMA Collage): heavy left anchor + staggered floating overlapping column
        const lw = isPort ? cW * 0.60 : cW * 0.56;
        items.push(makeBoardItem(hero, boardIdx, {
          x: cX, y: cY, w: lw, h: cH * 0.90, z: 1, fade: "right", fadeStrength: 0.30
        }));
        if (rest.length) {
          rest.forEach((a, idx) => {
            const slotH = (cH - gap * (rest.length - 1)) / rest.length;
            const stagger = (idx % 2 === 0) ? -lw * 0.14 : 0;
            items.push(makeBoardItem(a, boardIdx, {
              x: cX + lw + gap + stagger,
              y: cY + idx * (slotH + gap),
              w: cW - lw - gap - stagger,
              h: Math.max(90, slotH),
              z: 4 + idx,
              blend: ["analysis", "concept", "plan"].includes(a.role) ? "multiply" : "source-over"
            }));
          });
        }
        break;
      }
      case 4: {
        // 05 · 轴测矩阵数据 (MVRDV): disciplined analytical matrix putting axon/analysis front & center
        const all = sortAssetsByRole(bucket).reverse();
        const cols = isPort ? 2 : 3;
        items.push(...gridSliceItems(all, boardIdx, { x: cX, y: cY, w: cW, h: cH }, cols, gap));
        break;
      }
      case 5: {
        // 06 · 暗夜光影叠层 (ArchDaily): radial-feathered atmospheric anchor + glowing / crisp overlays
        items.push(makeBoardItem(hero, boardIdx, {
          x: cX + cW * 0.08,
          y: cY + cH * 0.04,
          w: cW * 0.84,
          h: cH * 0.62,
          z: 1,
          fade: "radial",
          fadeStrength: 0.62,
          opacity: 0.92
        }));
        if (rest.length) {
          items.push(...gridSliceItems(rest, boardIdx, {
            x: cX, y: cY + cH * 0.60, w: cW, h: cH * 0.40
          }, Math.min(4, rest.length), gap, (_a, idx) => ({ z: 5 + idx })));
        }
        break;
      }
      case 6: {
        // 07 · 拼贴 (MapToNap Classic Hero + Bottom Analysis Strip)
        const heroH = rest.length ? cH * 0.64 : cH;
        items.push(makeBoardItem(hero, boardIdx, { x: cX, y: cY, w: cW * 0.66, h: heroH, z: 1 }));
        const sideItems = rest.slice(0, 1);
        const botItems = rest.slice(1);
        if (sideItems.length) {
          items.push(makeBoardItem(sideItems[0], boardIdx, {
            x: cX + cW * 0.68, y: cY + heroH * 0.25, w: cW * 0.32, h: heroH * 0.75, z: 2, blend: "multiply"
          }));
        }
        if (botItems.length) {
          items.push(...gridSliceItems(botItems, boardIdx, {
            x: cX, y: cY + heroH + gap, w: cW, h: cH - heroH - gap
          }, Math.min(6, botItems.length), gap));
        }
        break;
      }
      case 7:
      case 9:
      case 12:
      case 13: {
        // 主图加侧栏家族 (Hero Left/Right + Narrative Sidebar)
        const heroRight = schemeIdx === 9 || schemeIdx === 13;
        const heroFrac = schemeIdx === 12 ? 0.54 : 0.62;
        const hw = cW * heroFrac - gap * 0.5;
        const sw = cW * (1 - heroFrac) - gap * 0.5;
        const hx = heroRight ? cX + sw + gap : cX;
        const sx = heroRight ? cX : cX + hw + gap;
        items.push(makeBoardItem(hero, boardIdx, {
          x: hx, y: cY, w: hw, h: cH, z: 1,
          fade: schemeIdx === 9 ? "left" : "none",
          fadeStrength: 0.42
        }));
        if (rest.length) {
          items.push(...gridSliceItems(rest, boardIdx, { x: sx, y: cY, w: sw, h: cH }, rest.length > 4 ? 2 : 1, gap));
        }
        break;
      }
      case 8: {
        // 09 · 全景 (Panorama Wide Top + Uncropped Bottom Band)
        const topH = rest.length ? cH * 0.54 : cH;
        items.push(makeBoardItem(hero, boardIdx, { x: 0, y: cY, w: W, h: topH, z: 1 }));
        if (rest.length) {
          items.push(...gridSliceItems(rest, boardIdx, {
            x: cX, y: cY + topH + gap, w: cW, h: cH - topH - gap
          }, Math.min(4, rest.length), gap));
        }
        break;
      }
      case 10:
      case 11:
      case 14:
      case 15: {
        // 标题横栏 + 角标圆窗叠层 + 极简画册双联
        const topPad = schemeIdx === 10 || schemeIdx === 11 ? cH * 0.10 : 0;
        if (schemeIdx === 14 && rest.length >= 1) {
          // Circular site medallion overlapping hero corner!
          items.push(makeBoardItem(hero, boardIdx, { x: cX, y: cY, w: cW * 0.78, h: cH * 0.68, z: 1 }));
          const medSize = Math.min(cW, cH) * 0.34;
          items.push(makeBoardItem(rest[0], boardIdx, {
            x: cX + cW - medSize, y: cY + cH * 0.68 - medSize * 0.85, w: medSize, h: medSize,
            z: 8, shape: "circle", blend: "source-over"
          }));
          if (rest.length > 1) {
            items.push(...gridSliceItems(rest.slice(1), boardIdx, {
              x: cX, y: cY + cH * 0.71, w: cW, h: cH * 0.29
            }, Math.min(5, rest.length - 1), gap));
          }
        } else if (schemeIdx === 15) {
          // Museum minimal spread
          const inset = Math.round(W * 0.05);
          items.push(...gridSliceItems(bucket, boardIdx, {
            x: cX + inset, y: cY + inset * 0.4, w: cW - inset * 2, h: cH - inset * 0.8
          }, isPort ? 1 : 2, gap * 2));
        } else {
          // Editorial header band + 2/3-col gallery with faded overlay accent on scheme 11
          const heroH = rest.length ? (cH - topPad) * 0.58 : cH - topPad;
          items.push(makeBoardItem(hero, boardIdx, {
            x: cX, y: cY + topPad, w: cW, h: heroH, z: 1,
            fade: schemeIdx === 11 ? "bottom" : "none",
            fadeStrength: 0.46
          }));
          if (rest.length) {
            items.push(...gridSliceItems(rest, boardIdx, {
              x: cX, y: cY + topPad + heroH + gap, w: cW, h: cH - topPad - heroH - gap
            }, Math.min(4, rest.length), gap, a => ({
              blend: schemeIdx === 11 && ["analysis", "concept"].includes(a.role) ? "multiply" : "source-over"
            })));
          }
        }
        break;
      }
      default: {
        items.push(...gridSliceItems(bucket, boardIdx, { x: cX, y: cY, w: cW, h: cH }, isPort ? 2 : 3, gap));
      }
    }
    return items;
  }

  const LAYOUT_SCHEMES = [
    { idx: 0, name: "方案 1 · 留白淡显叠层", arch: "隈研吾 · SANAA" },
    { idx: 1, name: "方案 2 · 生态叙事叠图", arch: "ASLA · Sasaki" },
    { idx: 2, name: "方案 3 · 分镜因果叙事", arch: "BIG Storyboard" },
    { idx: 3, name: "方案 4 · 杂志跨页张力", arch: "OMA · AMO" },
    { idx: 4, name: "方案 5 · 轴测矩阵数据", arch: "MVRDV" },
    { idx: 5, name: "方案 6 · 暗夜光影叠层", arch: "ArchDaily 竞赛" },
    { idx: 6, name: "方案 7 · 拼贴主副节奏", arch: "拼贴" },
    { idx: 7, name: "方案 8 · 主图加侧栏", arch: "主图加侧栏" },
    { idx: 8, name: "方案 9 · 全景视窗", arch: "全景" },
    { idx: 9, name: "方案 10 · 右锚主图渐隐", arch: "主图加侧栏" },
    { idx: 10, name: "方案 11 · 标题横栏叙事", arch: "标题横栏" },
    { idx: 11, name: "方案 12 · 标题横栏叠层", arch: "标题横栏" },
    { idx: 12, name: "方案 13 · 非对称平衡", arch: "主图加侧栏" },
    { idx: 13, name: "方案 14 · 剖面序列并置", arch: "主图加侧栏" },
    { idx: 14, name: "方案 15 · 圆窗角标叠压", arch: "拼贴" },
    { idx: 15, name: "方案 16 · 美术馆大留白", arch: "拼贴" }
  ];

  function generateLayoutItems(schemeIdx, state) {
    const { w: W, h: H } = getLogicalBoardSize(state.paper, state.orientation);
    const buckets = partitionAssetsIntoBoards(state.assets, state.boardCount);
    const allItems = [];
    for (let bi = 0; bi < state.boardCount; bi++) {
      const boardItems = buildSingleBoardLayout(schemeIdx, buckets[bi], bi, W, H, state.paper, state.orientation);
      allItems.push(...boardItems);
    }
    return allItems;
  }

  // ============================================================================
  // REUSABLE OFFSCREEN SCRATCH CANVASES & MASTER COMPOSITING RENDERER
  // ============================================================================
  const scratchCvs = document.createElement("canvas");
  const scratchCtx = scratchCvs.getContext("2d");

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (rad <= 0.5) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function resolveAccentColor(state) {
    if (state.accentHex) return state.accentHex;
    const hero = state.assets.find(a => a.role === "hero") || state.assets[0];
    if (hero) {
      const img = store.imgCache.get(hero.dataUrl);
      if (img && img.complete && img.naturalWidth > 0) {
        if (!hero._sampledAccent) hero._sampledAccent = sampleAccentColorFromImage(img);
        return hero._sampledAccent;
      }
    }
    return "#3c689e";
  }

  function renderBoardToCanvas(ctx, cssW, cssH, dpr, boardIdx, state, opts = {}) {
    const { w: BW, h: BH } = getLogicalBoardSize(state.paper, state.orientation);
    const sx = cssW / BW;
    const sy = cssH / BH;

    const style = VISUAL_STYLES[state.visualStyle] || VISUAL_STYLES.swiss;
    const gradeId = style.forceGrade || state.colorGrade || "balanced";
    const grade = COLOR_GRADES.find(g => g.id === gradeId) || COLOR_GRADES[0];
    const fontDef = FONT_CHOICES.find(f => f.id === state.fontId) || FONT_CHOICES[0];
    const accent = resolveAccentColor(state);

    ctx.save();
    ctx.setTransform(dpr * sx, 0, 0, dpr * sy, 0, 0);

    // 1. Background & Optional Background Gradient
    const gradMode = state.gradientMode === "auto"
      ? (state.visualStyle === "atmosphere" ? "bg_grad" : "none")
      : state.gradientMode;

    if (gradMode === "bg_grad") {
      const bg = ctx.createLinearGradient(0, 0, BW, BH);
      bg.addColorStop(0, style.bg);
      bg.addColorStop(1, style.bg2);
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = style.bg;
    }
    ctx.fillRect(0, 0, BW, BH);

    // Optional architectural Swiss grid faint marks
    const padX = Math.round(BW * 0.048);
    if (style.showGridMarks) {
      ctx.strokeStyle = style.isDark ? "rgba(255,255,255,0.06)" : "rgba(17,19,24,0.05)";
      ctx.lineWidth = 0.75;
      for (let c = 1; c < 6; c++) {
        const gx = padX + ((BW - padX * 2) * c) / 6;
        ctx.beginPath(); ctx.moveTo(gx, padX * 0.5); ctx.lineTo(gx, padX * 0.5 + 10); ctx.stroke();
      }
    }

    // Whole-page unified accent wash if switched ON
    if (state.tintAllAccent) {
      ctx.save();
      ctx.globalAlpha = style.isDark ? 0.14 : 0.06;
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, BW, BH);
      ctx.restore();
    }

    // 2. Editorial Header & Narrative Text
    const tTitle = (state.texts.title || "").trim();
    const tSub = (state.texts.subtitle || "").trim();
    const tBody = (state.texts.body || "").trim();
    const tFooter = (state.texts.footer || "").trim();
    const titleSz = state.titleSize || 28;
    const isFirst = boardIdx === 0;

    if (tTitle || tSub) {
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = style.ink;
      ctx.font = `800 ${isFirst ? titleSz : Math.max(18, titleSz * 0.72)}px ${fontDef.css}`;
      if (tTitle) ctx.fillText(tTitle, padX, padX * 0.78);

      const boardNumTag = `${String(boardIdx + 1).padStart(2, "0")} / ${String(state.boardCount).padStart(2, "0")}`;
      const subLine = tSub ? `${tSub} · ${boardNumTag}` : boardNumTag;
      ctx.fillStyle = accent;
      ctx.font = `700 11.5px ${fontDef.css}`;
      ctx.fillText(subLine, padX, padX * 0.78 + (isFirst ? titleSz + 6 : Math.max(24, titleSz * 0.78)));
    }

    // Optional Narrative Paragraph (top-right editorial block on Board 1 if present)
    if (isFirst && tBody) {
      const lines = tBody.split(/\r?\n/);
      const lead = lines[0] || "";
      const bodyLines = lines.slice(1).join(" ").trim();
      const bx = Math.round(BW * 0.62);
      const maxW = BW - padX - bx;
      let by = padX * 0.78;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      if (lead) {
        ctx.fillStyle = style.ink;
        ctx.font = `700 12.5px ${fontDef.css}`;
        ctx.fillText(lead, bx, by, maxW);
        by += 18;
      }
      if (bodyLines) {
        ctx.fillStyle = style.muted;
        ctx.font = `400 11px ${fontDef.css}`;
        const words = bodyLines.split("");
        let line = "";
        let row = 0;
        for (let i = 0; i < words.length && row < 3; i++) {
          const test = line + words[i];
          if (ctx.measureText(test).width > maxW) {
            ctx.fillText(line, bx, by + row * 16);
            line = words[i];
            row++;
          } else {
            line = test;
          }
        }
        if (line && row < 3) ctx.fillText(line, bx, by + row * 16);
      }
    }

    // Footer Metadata
    if (tFooter || style.showGridMarks) {
      const fy = BH - padX * 0.68;
      ctx.strokeStyle = style.isDark ? "rgba(255,255,255,0.12)" : "rgba(17,19,24,0.10)";
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(padX, fy - 7); ctx.lineTo(BW - padX, fy - 7); ctx.stroke();

      ctx.fillStyle = style.muted;
      ctx.font = `500 10px ${fontDef.css}`;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText(tFooter || "LandNap Semantic Boards · Architecture & Urbanism", padX, fy);
      ctx.textAlign = "right";
      ctx.fillText(`BOARD ${String(boardIdx + 1).padStart(2, "0")}`, BW - padX, fy);
    }

    // 3. Draw Image Items Sorted by Z-Order (True Offscreen Scratch Canvas Compositing!)
    const boardItems = state.items
      .filter(it => it.boardIdx === boardIdx)
      .slice()
      .sort((a, b) => (a.z ?? 1) - (b.z ?? 1));

    const cornerPx = state.cornerMode === "auto"
      ? style.radius
      : ({ sharp: 0, sm: 8, lg: 22 }[state.cornerMode] ?? 0);

    boardItems.forEach((it, idxOnBoard) => {
      const asset = state.assets.find(a => a.uid === it.assetUid);
      if (!asset) return;
      const img = store.imgCache.get(asset.dataUrl);
      if (!img || !img.complete || img.naturalWidth === 0) return;

      const ix = it.x, iy = it.y, iw = Math.max(8, it.w), ih = Math.max(8, it.h);
      const effScale = Math.min(3, Math.max(1, (opts.exportScale || dpr) * sx));
      const sw = Math.max(2, Math.round(iw * effScale));
      const sh = Math.max(2, Math.round(ih * effScale));

      if (scratchCvs.width !== sw || scratchCvs.height !== sh) {
        scratchCvs.width = sw;
        scratchCvs.height = sh;
      } else {
        scratchCtx.clearRect(0, 0, sw, sh);
      }

      scratchCtx.save();
      scratchCtx.setTransform(effScale, 0, 0, effScale, 0, 0);

      // Shape Clipping inside scratch canvas
      const effShape = it.shape === "auto" ? (cornerPx > 0 ? "rounded" : "rect") : it.shape;
      if (effShape === "circle") {
        const cx = iw / 2, cy = ih / 2, rad = Math.min(iw, ih) / 2;
        scratchCtx.beginPath();
        scratchCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        scratchCtx.clip();
      } else {
        drawRoundedRectPath(scratchCtx, 0, 0, iw, ih, effShape === "rounded" ? Math.max(8, cornerPx) : cornerPx);
        scratchCtx.clip();
      }

      // Fit/Cover/Crop Image Math
      const natW = img.naturalWidth, natH = img.naturalHeight;
      const imgAspect = natW / natH;
      const boxAspect = iw / ih;
      let drawW, drawH;
      if (it.fitMode === "contain") {
        if (imgAspect > boxAspect) { drawW = iw; drawH = iw / imgAspect; }
        else { drawH = ih; drawW = ih * imgAspect; }
      } else {
        if (imgAspect > boxAspect) { drawH = ih; drawW = ih * imgAspect; }
        else { drawW = iw; drawH = iw / imgAspect; }
      }
      const zoom = it.cropZoom || 1.0;
      drawW *= zoom;
      drawH *= zoom;
      const dx = (iw - drawW) * (it.cropX ?? 0.5);
      const dy = (ih - drawH) * (it.cropY ?? 0.5);

      // Combine individual tone sliders + global color grading + 图纸提亮
      const liftBright = (state.brightenDrawings && it.brightenAuto) ? 1.06 : 1.0;
      const liftContrast = (state.brightenDrawings && it.brightenAuto) ? 1.08 : 1.0;
      const finBright = Math.max(0.4, Math.min(1.8, (it.brightness ?? 1.0) * grade.bright * liftBright));
      const finContrast = Math.max(0.4, Math.min(2.0, (it.contrast ?? 1.0) * grade.contrast * liftContrast));
      const finSat = Math.max(0.0, Math.min(2.0, (it.saturate ?? 1.0) * grade.sat));
      const needCssFilter = Math.abs(finBright - 1) > 0.015 || Math.abs(finContrast - 1) > 0.015 || Math.abs(finSat - 1) > 0.015;
      if (needCssFilter) {
        scratchCtx.filter = `brightness(${finBright.toFixed(2)}) contrast(${finContrast.toFixed(2)}) saturate(${finSat.toFixed(2)})`;
      }
      scratchCtx.drawImage(img, dx, dy, drawW, drawH);
      if (needCssFilter) scratchCtx.filter = "none";

      // Apply Color Grading Tint / Individual Warmth / Whole-page Accent Wash safely inside clipped scratch canvas
      if (grade.tint && grade.tintAlpha > 0) {
        scratchCtx.globalCompositeOperation = "color";
        scratchCtx.globalAlpha = grade.tintAlpha;
        scratchCtx.fillStyle = grade.tint;
        scratchCtx.fillRect(0, 0, iw, ih);
        scratchCtx.globalAlpha = 1;
      }
      if (it.warmth && Math.abs(it.warmth) > 1) {
        scratchCtx.globalCompositeOperation = "soft-light";
        scratchCtx.globalAlpha = Math.min(0.45, Math.abs(it.warmth) / 100);
        scratchCtx.fillStyle = it.warmth > 0 ? "#f59e0b" : "#3b82f6";
        scratchCtx.fillRect(0, 0, iw, ih);
        scratchCtx.globalAlpha = 1;
      }
      if (state.tintAllAccent) {
        scratchCtx.globalCompositeOperation = "color";
        scratchCtx.globalAlpha = 0.28;
        scratchCtx.fillStyle = accent;
        scratchCtx.fillRect(0, 0, iw, ih);
        scratchCtx.globalAlpha = 1;
      }

      // Edge Feather / Atmospheric Fade via destination-in ONLY on scratch canvas!
      const effectiveFade = (it.fade && it.fade !== "none")
        ? it.fade
        : (gradMode === "hero_fade" && asset.role === "hero" ? "bottom" : "none");
      const fadeStr = Math.max(0.12, Math.min(0.95, it.fadeStrength ?? 0.55));
      if (effectiveFade !== "none") {
        scratchCtx.globalCompositeOperation = "destination-in";
        let g = null;
        if (effectiveFade === "bottom") {
          g = scratchCtx.createLinearGradient(0, ih * (1 - fadeStr), 0, ih);
          g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
        } else if (effectiveFade === "top") {
          g = scratchCtx.createLinearGradient(0, 0, 0, ih * fadeStr);
          g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)");
        } else if (effectiveFade === "left") {
          g = scratchCtx.createLinearGradient(0, 0, iw * fadeStr, 0);
          g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)");
        } else if (effectiveFade === "right") {
          g = scratchCtx.createLinearGradient(iw * (1 - fadeStr), 0, iw, 0);
          g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
        } else if (effectiveFade === "radial") {
          const cx = iw / 2, cy = ih / 2, maxR = Math.hypot(cx, cy);
          g = scratchCtx.createRadialGradient(cx, cy, maxR * Math.max(0.1, 0.72 - fadeStr * 0.55), cx, cy, maxR);
          g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
        }
        if (g) {
          scratchCtx.fillStyle = g;
          scratchCtx.fillRect(0, 0, iw, ih);
        }
      }
      scratchCtx.restore();

      // Composite scratch canvas onto main board with blend mode & opacity
      // On dark ("夜色") boards, prevent "multiply" from turning light-paper linework completely black
      const effBlend = (style.isDark && it.blend === "multiply") ? "source-over" : (it.blend || "source-over");
      ctx.save();
      if (style.cardShadow && effBlend === "source-over" && effectiveFade === "none" && it.opacity > 0.75) {
        ctx.shadowColor = style.isDark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.08)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 4;
      }
      ctx.globalAlpha = Math.max(0.05, Math.min(1, it.opacity ?? 1));
      ctx.globalCompositeOperation = effBlend;
      ctx.drawImage(scratchCvs, 0, 0, sw, sh, ix, iy, iw, ih);
      ctx.restore();

      // Optional hairline frame when visual style uses hairlines and item isn't blended/feathered
      if ((style.cardBorder === "hairline" || style.cardBorder === "hairlineDark") && effectiveFade === "none" && effBlend === "source-over") {
        ctx.save();
        ctx.strokeStyle = style.isDark ? "rgba(255,255,255,0.16)" : "rgba(17,19,24,0.16)";
        ctx.lineWidth = 0.9;
        if (effShape === "circle") {
          ctx.beginPath(); ctx.arc(ix + iw / 2, iy + ih / 2, Math.min(iw, ih) / 2, 0, Math.PI * 2); ctx.stroke();
        } else {
          drawRoundedRectPath(ctx, ix, iy, iw, ih, effShape === "rounded" ? Math.max(8, cornerPx) : cornerPx);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Optional Numbered Diagram Caption ("01 图名")
      if (state.showCaptions && it.showCaption !== false) {
        const num = String(idxOnBoard + 1).padStart(2, "0");
        const cy = iy + ih + 5;
        if (cy + 14 < BH - padX * 0.4) {
          ctx.save();
          ctx.textBaseline = "top";
          ctx.textAlign = "left";
          ctx.font = `700 9.5px ${fontDef.css}`;
          ctx.fillStyle = accent;
          ctx.fillText(num, ix, cy);
          const numW = ctx.measureText(num + " ").width;
          ctx.fillStyle = style.muted;
          ctx.font = `500 9.5px ${fontDef.css}`;
          ctx.fillText(asset.title || "", ix + numW, cy, Math.max(20, iw - numW));
          ctx.restore();
        }
      }
    });

    // 4. Free Canvas Text Items
    const boardTexts = state.textItems.filter(t => t.boardIdx === boardIdx);
    boardTexts.forEach(t => {
      ctx.save();
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = t.color || style.ink;
      const weight = t.bold ? 700 : 500;
      ctx.font = `${weight} ${t.size || 18}px ${fontDef.css}`;
      const lines = String(t.text || "双击编辑文字").split(/\r?\n/);
      const lh = (t.size || 18) * 1.35;
      lines.forEach((ln, idx) => ctx.fillText(ln, t.x, t.y + idx * lh, t.w));
      ctx.restore();
    });

    // 5. Interactive Selection Handles, Snap Guides, Crop Dimming (Stage UI Only!)
    if (opts.interactive) {
      if (opts.snapGuides && opts.snapGuides.length) {
        ctx.save();
        ctx.strokeStyle = "#e8413a";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        opts.snapGuides.forEach(g => {
          ctx.beginPath();
          if (g.x != null) { ctx.moveTo(g.x, 0); ctx.lineTo(g.x, BH); }
          if (g.y != null) { ctx.moveTo(0, g.y); ctx.lineTo(BW, g.y); }
          ctx.stroke();
        });
        ctx.restore();
      }

      if (opts.swapTargetId) {
        const tgt = boardItems.find(x => x.id === opts.swapTargetId);
        if (tgt) {
          ctx.save();
          ctx.strokeStyle = "#e8413a";
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(tgt.x, tgt.y, tgt.w, tgt.h);
          ctx.fillStyle = "rgba(232,65,58,0.12)";
          ctx.fillRect(tgt.x, tgt.y, tgt.w, tgt.h);
          ctx.restore();
        }
      }

      const sel = boardItems.find(x => x.id === opts.selectedId) || boardTexts.find(x => x.id === opts.selectedId);
      if (sel) {
        ctx.save();
        const isCrop = opts.cropItemId === sel.id;
        const selCol = style.isDark ? "#ffffff" : "#111318";
        ctx.strokeStyle = isCrop ? "#e8413a" : selCol;
        ctx.lineWidth = 2;
        if (isCrop) ctx.setLineDash([5, 4]);
        ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);
        ctx.setLineDash([]);

        if (!isCrop) {
          // 4 Crisp White Square Corner Handles
          const hs = 9;
          const corners = [
            [sel.x, sel.y],
            [sel.x + sel.w, sel.y],
            [sel.x, sel.y + sel.h],
            [sel.x + sel.w, sel.y + sel.h]
          ];
          corners.forEach(([cx, cy]) => {
            ctx.fillStyle = style.isDark ? "#111318" : "#ffffff";
            ctx.strokeStyle = selCol;
            ctx.lineWidth = 1.8;
            ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
            ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
          });
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // ============================================================================
  // MASTER MOUNT ENTRY: NS.mountMtnBoards
  // ============================================================================
  NS.mountMtnBoards = function (host, scene, helpers) {
    if (host._boardsAbort) { try { host._boardsAbort.abort(); } catch {} }
    const ac = new AbortController();
    host._boardsAbort = ac;
    const sig = ac.signal;

    const cityShort = scene && scene.meta && scene.meta.name ? scene.meta.name.split("·")[0].trim() : "Site";

    // Persistent board deck state in store
    if (!store.deckState) {
      let restored = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) restored = JSON.parse(raw);
      } catch (_e) {}

      store.deckState = restored && restored.paper ? restored : {
        step: 1, // 1: 图片 | 2: 展板 | 3: 版式 | 4: 微调
        assets: [],
        boardCount: 2,
        orientation: "landscape",
        paper: "a1",
        schemeIdx: 0,
        activeBoardIdx: 0,
        visualStyle: "swiss",
        cornerMode: "auto",
        gradientMode: "auto",
        accentHex: null,
        colorGrade: "balanced",
        brightenDrawings: true,
        tintAllAccent: false,
        fontId: "Inter",
        titleSize: 30,
        showCaptions: true,
        showMoreLayouts: false,
        dragMode: "overlap", // overlap | swap
        texts: {
          title: `${cityShort} · 空间设计展板`,
          subtitle: scene && scene.meta ? `${scene.meta.name} · 场地与方案推演` : "Site Analysis & Urban Design",
          body: "叙事与空间组织\n依托实地建筑肌理与慢行系统，构建多尺度叠层空间秩序与公共活力核心。",
          footer: "LandNap Studio · 建筑与景观展板"
        },
        items: [],
        textItems: [],
        selectedId: null,
        cropItemId: null,
        openAcc: { text: false, font: false, look: true, color: false }
      };
    }

    const st = store.deckState;
    const history = { stack: [], idx: -1 };

    function pushHistory() {
      const snap = JSON.stringify({
        items: st.items,
        textItems: st.textItems,
        boardCount: st.boardCount,
        visualStyle: st.visualStyle,
        colorGrade: st.colorGrade
      });
      if (history.stack[history.idx] === snap) return;
      history.stack = history.stack.slice(0, history.idx + 1);
      history.stack.push(snap);
      if (history.stack.length > 30) history.stack.shift();
      history.idx = history.stack.length - 1;
      saveDeckSafe();
    }

    function applyUndoRedo(delta) {
      const next = history.idx + delta;
      if (next < 0 || next >= history.stack.length) return;
      history.idx = next;
      const snap = JSON.parse(history.stack[next]);
      st.items = snap.items;
      st.textItems = snap.textItems;
      st.boardCount = snap.boardCount;
      st.visualStyle = snap.visualStyle;
      st.colorGrade = snap.colorGrade;
      if (st.activeBoardIdx >= st.boardCount) st.activeBoardIdx = Math.max(0, st.boardCount - 1);
      renderAll();
    }

    function saveDeckSafe() {
      try {
        // Persist heavy image payloads in IndexedDB cleanly, keep localStorage super lightweight
        const assetBlobMap = {};
        const metaAssets = (st.assets || []).map(a => {
          if (a.dataUrl) assetBlobMap[a.uid] = a.dataUrl;
          return { uid: a.uid, title: a.title, role: a.role, w: a.w, h: a.h };
        });
        const lite = Object.assign({}, st, { selectedId: null, cropItemId: null, assets: metaAssets });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(lite));
        idbSet("assets_v1", assetBlobMap);
        if (store.tray && store.tray.length) {
          idbSet("tray_v1", store.tray.slice(0, 24));
        }
      } catch (_e) {}
    }

    // Populate waiting tray with current site's active 01 场地分析 diagrams if empty
    async function seedTrayFromCurrentSite(autoAddAll = false) {
      if (!helpers || typeof helpers.getActiveDiagramList !== "function") return;
      const list = helpers.getActiveDiagramList();
      if (!st.traySeededForSite || st.traySeededForSite !== (scene && scene.meta && scene.meta.name)) {
        st.traySeededForSite = scene && scene.meta ? scene.meta.name : "site";
        // Generate site cover massing card
        const coverUrl = buildGeneratedSiteCoverDataUrl(scene, cityShort);
        await sendToBoardsTray({
          key: `site-cover:${st.traySeededForSite}`,
          title: `${cityShort} · 场地体块鸟瞰`,
          sourceTag: "三维体块",
          role: "hero",
          dataUrl: coverUrl,
          silent: true
        });
        for (const d of list) {
          await sendToBoardsTray({
            key: `2d:${d.id}:${st.traySeededForSite}`,
            title: d.name,
            sourceTag: "场地分析",
            role: "analysis",
            svgString: d.svg,
            silent: true
          });
        }
      }
      if (autoAddAll) addAllFromTray();
      renderStage();
    }

    function addAssetObj(entry) {
      if (st.assets.some(a => a.title === entry.title && a.dataUrl === entry.dataUrl)) return false;
      st.assets.push({
        uid: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: entry.title,
        role: entry.role || "analysis",
        dataUrl: entry.dataUrl,
        w: entry.w || 1200,
        h: entry.h || 900
      });
      return true;
    }

    function addSingleFromTray(uid) {
      const it = store.tray.find(x => x.uid === uid);
      if (!it) return;
      addAssetObj(it);
      if (st.assets.length > 0 && st.items.length > 0 && st.step >= 2) {
        st.items = generateLayoutItems(st.schemeIdx, st);
        pushHistory();
      }
      renderAll();
    }

    function addAllFromTray() {
      let added = 0;
      store.tray.forEach(it => { if (addAssetObj(it)) added++; });
      if (st.assets.length > 0) {
        st.items = generateLayoutItems(st.schemeIdx, st);
        pushHistory();
      }
      renderAll();
      return added;
    }

    async function handleFilesUpload(fileList, alsoAddToCanvas = false) {
      const files = Array.from(fileList || []).filter(f => /image\/(png|jpeg|jpg|webp|svg\+xml)/i.test(f.type) || /\.(png|jpe?g|webp|svg)$/i.test(f.name));
      for (const f of files) {
        try {
          if (/svg/i.test(f.type) || /\.svg$/i.test(f.name)) {
            const txt = await f.text();
            const res = await svgStringToPngDataUrl(txt, 1600);
            const title = f.name.replace(/\.[^.]+$/, "");
            const entry = { uid: `up_${Date.now()}`, title, role: guessRoleFromMeta(title), dataUrl: res.dataUrl, w: res.w, h: res.h };
            await loadImageEl(res.dataUrl);
            addAssetObj(entry);
          } else {
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(r.result);
              r.onerror = rej;
              r.readAsDataURL(f);
            });
            const im = await loadImageEl(dataUrl);
            const title = f.name.replace(/\.[^.]+$/, "");
            const role = guessRoleFromMeta(title);
            const entry = {
              uid: `up_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              title, role, dataUrl, w: im.naturalWidth, h: im.naturalHeight
            };
            addAssetObj(entry);
            if (alsoAddToCanvas) {
              const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
              const n = makeBoardItem(entry, st.activeBoardIdx, {
                x: BW * 0.25, y: BH * 0.25, w: BW * 0.36, h: BH * 0.32, z: st.items.length + 10
              });
              st.items.push(n);
              st.selectedId = n.id;
            }
          }
        } catch (err) {
          console.warn("Image upload failed:", err);
        }
      }
      if (!alsoAddToCanvas && st.assets.length && st.step >= 2) {
        st.items = generateLayoutItems(st.schemeIdx, st);
      }
      pushHistory();
      renderAll();
    }

    // Build Root DOM Shell
    host.innerHTML = `
      <div class="bd-root">
        <aside class="bd-side">
          <div class="bd-side-head">
            <div class="bd-brand"><span class="bd-brand-dot"></span><span>LandNap 展板</span></div>
            <div class="bd-side-actions">
              <button class="bd-mini-btn" id="bdBtnSyncSite" title="提取当前场地分析图集到等候区">载入场地</button>
              <button class="bd-mini-btn" id="bdBtnNew">新建</button>
            </div>
          </div>
          <div class="bd-steps" id="bdStepsBar"></div>
          <div class="bd-side-body" id="bdSideBody"></div>
          <div class="bd-side-foot" id="bdSideFoot"></div>
        </aside>
        <section class="bd-stage" id="bdStage"></section>
        <input type="file" id="bdFileInput" accept=".png,.jpg,.jpeg,.webp,.svg" multiple style="display:none;" />
      </div>
    `;

    const sideBody = host.querySelector("#bdSideBody");
    const sideFoot = host.querySelector("#bdSideFoot");
    const stepsBar = host.querySelector("#bdStepsBar");
    const stageEl = host.querySelector("#bdStage");
    const fileInp = host.querySelector("#bdFileInput");

    let fileAddToCanvas = false;
    fileInp.onchange = e => {
      if (e.target.files && e.target.files.length) handleFilesUpload(e.target.files, fileAddToCanvas);
      e.target.value = "";
    };

    host.querySelector("#bdBtnNew").onclick = () => {
      st.assets = [];
      st.items = [];
      st.textItems = [];
      st.selectedId = null;
      st.cropItemId = null;
      st.step = 1;
      saveDeckSafe();
      renderAll();
    };

    host.querySelector("#bdBtnSyncSite").onclick = async () => {
      st.traySeededForSite = null;
      await seedTrayFromCurrentSite(true);
    };

    // Keep waiting tray live-synced while mounted
    store.onTrayChange = () => {
      if (host.isConnected && st.step === 1) renderStage();
    };

    function renderStepsBar() {
      const names = ["图片", "展板", "版式", "微调"];
      stepsBar.innerHTML = names.map((nm, idx) => {
        const s = idx + 1;
        const disabled = s > 1 && st.assets.length === 0;
        const cls = s === st.step ? "active" : (s < st.step ? "done" : "");
        return `<button class="bd-step-btn ${cls}" data-bd-step="${s}" ${disabled ? "disabled" : ""}>${nm}</button>`;
      }).join("");
      stepsBar.querySelectorAll("[data-bd-step]").forEach(b => {
        b.onclick = () => goStep(parseInt(b.dataset.bdStep, 10));
      });
    }

    function goStep(s) {
      if (s > 1 && st.assets.length === 0) return;
      if (s >= 2 && st.items.length === 0) {
        st.items = generateLayoutItems(st.schemeIdx, st);
        pushHistory();
      }
      st.step = s;
      st.selectedId = null;
      st.cropItemId = null;
      renderAll();
    }

    function renderSidebar() {
      renderStepsBar();

      if (st.step === 1) {
        sideBody.innerHTML = `
          <h2 class="bd-h2">放入图片</h2>
          <p class="bd-lead">把项目的图一次拖进来，或从右侧「排版等候区」一键加入。每张图会先猜一个类型，看一眼，不对就点一下改，然后继续。</p>
          <div class="bd-dropzone" id="bdDropzone">
            <div class="bd-dropzone-title">拖入效果图、分析图和图纸</div>
            <div class="bd-dropzone-sub">支持 JPG / PNG / SVG，张数不限</div>
          </div>
          <div class="bd-role-guide">
            <div class="bd-role-guide-title">9 类建筑语义的作用</div>
            ${ROLES.map(r => `<div class="bd-role-row"><strong>${r.name}</strong><span>${r.hint}</span></div>`).join("")}
          </div>
        `;
        const dz = sideBody.querySelector("#bdDropzone");
        dz.onclick = () => { fileAddToCanvas = false; fileInp.click(); };
        dz.ondragover = e => { e.preventDefault(); dz.classList.add("dragover"); };
        dz.ondragleave = () => dz.classList.remove("dragover");
        dz.ondrop = e => {
          e.preventDefault(); dz.classList.remove("dragover");
          if (e.dataTransfer && e.dataTransfer.files) handleFilesUpload(e.dataTransfer.files, false);
        };

        sideFoot.innerHTML = `
          <button class="bd-btn-next" id="bdNextBtn" ${st.assets.length === 0 ? "disabled" : ""}>
            ${st.assets.length === 0 ? "请先加入至少 1 张图" : `继续（已选 ${st.assets.length} 张）`}
          </button>
        `;
        sideFoot.querySelector("#bdNextBtn").onclick = () => goStep(2);
        return;
      }

      if (st.step === 2) {
        const n = st.assets.length;
        const recCount = n <= 4 ? 1 : (n <= 9 ? 2 : (n <= 14 ? 3 : 4));
        sideBody.innerHTML = `
          <h2 class="bd-h2">做几张展板？</h2>
          <p class="bd-lead">共 ${n} 张图。选展板数量、方向和纸张尺寸，右侧实时预览多板分流。</p>
          <div class="bd-group-lbl">展板数量</div>
          <div class="bd-count-list">
            ${[1, 2, 3, 4].map(cnt => {
              const per = Math.max(1, Math.round(n / cnt));
              return `
                <button class="bd-count-card ${st.boardCount === cnt ? "active" : ""}" data-bd-cnt="${cnt}">
                  <div class="bd-count-left">
                    <span class="bd-count-num">${cnt}</span>
                    <div>
                      <div class="bd-count-title">${cnt} 张展板</div>
                      <div class="bd-count-sub">平均每张约 ${per} 张图</div>
                    </div>
                  </div>
                  ${cnt === recCount ? `<span class="bd-rec-pill">推荐</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>
          <div class="bd-group-lbl">方向</div>
          <div class="bd-seg-row">
            <button class="bd-seg-btn ${st.orientation === "portrait" ? "active" : ""}" data-bd-ori="portrait">▯ 竖版</button>
            <button class="bd-seg-btn ${st.orientation === "landscape" ? "active" : ""}" data-bd-ori="landscape">▭ 横版</button>
          </div>
          <div class="bd-group-lbl">纸张</div>
          <div class="bd-seg-row">
            ${[
              { id: "a1", nm: "A1" },
              { id: "a2", nm: "A2" },
              { id: "a3", nm: "A3" },
              { id: "s169", nm: "16:9 汇报" }
            ].map(p => `<button class="bd-seg-btn ${st.paper === p.id ? "active" : ""}" data-bd-paper="${p.id}">${p.nm}</button>`).join("")}
          </div>
        `;
        sideBody.querySelectorAll("[data-bd-cnt]").forEach(b => {
          b.onclick = () => {
            st.boardCount = parseInt(b.dataset.bdCnt, 10);
            st.activeBoardIdx = Math.min(st.activeBoardIdx, st.boardCount - 1);
            st.items = generateLayoutItems(st.schemeIdx, st);
            pushHistory();
            renderAll();
          };
        });
        sideBody.querySelectorAll("[data-bd-ori]").forEach(b => {
          b.onclick = () => {
            st.orientation = b.dataset.bdOri;
            st.items = generateLayoutItems(st.schemeIdx, st);
            pushHistory();
            renderAll();
          };
        });
        sideBody.querySelectorAll("[data-bd-paper]").forEach(b => {
          b.onclick = () => {
            st.paper = b.dataset.bdPaper;
            st.items = generateLayoutItems(st.schemeIdx, st);
            pushHistory();
            renderAll();
          };
        });

        sideFoot.innerHTML = `
          <button class="bd-btn-back" id="bdBackBtn">返回</button>
          <button class="bd-btn-next" id="bdNextBtn">继续</button>
        `;
        sideFoot.querySelector("#bdBackBtn").onclick = () => goStep(1);
        sideFoot.querySelector("#bdNextBtn").onclick = () => goStep(3);
        return;
      }

      if (st.step === 3) {
        sideBody.innerHTML = `
          <h2 class="bd-h2">选一个版式</h2>
          <p class="bd-lead">已融入 6 大建筑与景观大师流派（留白淡显叠层、ASLA 生态叠图、BIG 分镜、OMA 张力、MVRDV 矩阵、ArchDaily 暗夜光影）。选一套进入微调，之后哪里都能改。</p>
          <div style="padding:10px 12px;border-radius:12px;background:#f9f9fb;border:1px solid #e4e4e7;font-size:12px;line-height:1.6;color:#52525b;">
            <strong style="color:#111318;">当前选中：</strong>${LAYOUT_SCHEMES[st.schemeIdx].name}<br/>
            <span style="font-size:11px;">构图流派：${LAYOUT_SCHEMES[st.schemeIdx].arch}</span>
          </div>
        `;
        sideFoot.innerHTML = `
          <button class="bd-btn-back" id="bdBackBtn">返回</button>
          <button class="bd-btn-next" id="bdNextBtn">进入微调</button>
        `;
        sideFoot.querySelector("#bdBackBtn").onclick = () => goStep(2);
        sideFoot.querySelector("#bdNextBtn").onclick = () => goStep(4);
        return;
      }

      // STEP 4: 微调 (Layer Inspector + 文字 + 字体 + 外观 + 色彩统一)
      const selImg = st.items.find(x => x.id === st.selectedId);
      const selTxt = st.textItems.find(x => x.id === st.selectedId);
      const selAsset = selImg ? st.assets.find(a => a.uid === selImg.assetUid) : null;

      let layerInspectorHtml = "";
      if (selImg) {
        layerInspectorHtml = `
          <div class="bd-layer-box">
            <div class="bd-layer-head">
              <span>图层艺术微调 · ${escapeHtml(selAsset ? selAsset.title : "图片")}</span>
              <div style="display:flex;gap:4px;">
                <button class="bd-chip" data-z="top" title="置顶" style="height:22px;padding:0 6px;">顶</button>
                <button class="bd-chip" data-z="up" title="上移" style="height:22px;padding:0 6px;">↑</button>
                <button class="bd-chip" data-z="down" title="下移" style="height:22px;padding:0 6px;">↓</button>
                <button class="bd-chip" data-z="bottom" title="置底" style="height:22px;padding:0 6px;">底</button>
              </div>
            </div>

            <div class="bd-group-lbl" style="margin:2px 0;">混合叠层模式（去白底/融暗底）</div>
            <div class="bd-chip-wrap">
              ${BLEND_MODES.map(m => `<button class="bd-chip ${selImg.blend === m.id ? "active" : ""}" data-it-blend="${m.id}">${m.name}</button>`).join("")}
            </div>

            <div class="bd-group-lbl" style="margin:2px 0;">边缘淡显羽化</div>
            <div class="bd-chip-wrap">
              ${FADE_DIRS.map(f => `<button class="bd-chip ${selImg.fade === f.id ? "active" : ""}" data-it-fade="${f.id}">${f.name}</button>`).join("")}
            </div>
            ${selImg.fade !== "none" ? `
              <div class="bd-slider-row"><span>羽化范围</span><input type="range" id="itFadeStr" min="0.15" max="0.95" step="0.05" value="${selImg.fadeStrength ?? 0.55}" /><span>${Math.round((selImg.fadeStrength ?? 0.55) * 100)}%</span></div>
            ` : ""}

            <div class="bd-slider-row"><span>不透明度</span><input type="range" id="itOpacity" min="0.1" max="1" step="0.05" value="${selImg.opacity ?? 1}" /><span>${Math.round((selImg.opacity ?? 1) * 100)}%</span></div>
            <div class="bd-slider-row"><span>对比度</span><input type="range" id="itContrast" min="0.6" max="1.6" step="0.05" value="${selImg.contrast ?? 1}" /><span>${Math.round((selImg.contrast ?? 1) * 100)}%</span></div>
            <div class="bd-slider-row"><span>亮度</span><input type="range" id="itBright" min="0.6" max="1.5" step="0.05" value="${selImg.brightness ?? 1}" /><span>${Math.round((selImg.brightness ?? 1) * 100)}%</span></div>
            <div class="bd-slider-row"><span>饱和度</span><input type="range" id="itSat" min="0" max="1.6" step="0.05" value="${selImg.saturate ?? 1}" /><span>${Math.round((selImg.saturate ?? 1) * 100)}%</span></div>
            <div class="bd-slider-row"><span>色温冷暖</span><input type="range" id="itWarm" min="-45" max="45" step="3" value="${selImg.warmth ?? 0}" /><span>${selImg.warmth || 0}</span></div>
          </div>
        `;
      } else if (selTxt) {
        layerInspectorHtml = `
          <div class="bd-layer-box">
            <div class="bd-layer-head"><span>自由文字微调</span></div>
            <textarea class="bd-textarea" id="itTxtEdit" style="min-height:60px;">${escapeHtml(selTxt.text)}</textarea>
            <div class="bd-slider-row"><span>字号</span><input type="range" id="itTxtSize" min="11" max="54" step="1" value="${selTxt.size || 18}" /><span>${selTxt.size || 18}px</span></div>
            <div class="bd-switch-row"><span>粗体显示</span><button class="bd-switch ${selTxt.bold ? "on" : ""}" id="itTxtBold"></button></div>
          </div>
        `;
      }

      sideBody.innerHTML = `
        <h2 class="bd-h2">微调</h2>
        <p class="bd-lead">点击选中图块即可调整叠加混合、边缘淡显与对比度；拖拽支持「自由叠放」或「互换位置」，双击图片裁剪，双击文字直接改。</p>
        ${layerInspectorHtml}

        <div class="bd-acc">
          <button class="bd-acc-head" data-acc="text"><span>文字<small>可不填</small></span><span>${st.openAcc.text ? "⌃" : "⌄"}</span></button>
          ${st.openAcc.text ? `
            <div class="bd-acc-body">
              <input class="bd-inp" id="txTitle" maxlength="80" placeholder="项目名称" value="${escapeHtml(st.texts.title)}" />
              <input class="bd-inp" id="txSub" maxlength="120" placeholder="地点 · 功能" value="${escapeHtml(st.texts.subtitle)}" />
              <textarea class="bd-textarea" id="txBody" placeholder="几句项目说明（首行短句+换行自动转为小标题）">${escapeHtml(st.texts.body)}</textarea>
              <input class="bd-inp" id="txFooter" maxlength="140" placeholder="姓名 · 学校 · 年份" value="${escapeHtml(st.texts.footer)}" />
            </div>
          ` : ""}
        </div>

        <div class="bd-acc">
          <button class="bd-acc-head" data-acc="font"><span>字体</span><span>${st.openAcc.font ? "⌃" : "⌄"}</span></button>
          ${st.openAcc.font ? `
            <div class="bd-acc-body">
              <div class="bd-chip-wrap">
                ${FONT_CHOICES.map(f => `<button class="bd-chip ${st.fontId === f.id ? "active" : ""}" data-bd-font="${f.id}">${f.label}</button>`).join("")}
              </div>
              <div class="bd-slider-row"><span>标题大小</span><input type="range" id="bdTitleSize" min="18" max="48" step="1" value="${st.titleSize}" /><span>${st.titleSize}</span></div>
              <div class="bd-switch-row"><span>图片下显示图名</span><button class="bd-switch ${st.showCaptions ? "on" : ""}" id="bdSwCaps"></button></div>
            </div>
          ` : ""}
        </div>

        <div class="bd-acc">
          <button class="bd-acc-head" data-acc="look"><span>外观</span><span>${st.openAcc.look ? "⌃" : "⌄"}</span></button>
          ${st.openAcc.look ? `
            <div class="bd-acc-body">
              <div class="bd-group-lbl" style="margin:0;">风格</div>
              <div class="bd-chip-wrap">
                ${Object.values(VISUAL_STYLES).map(s => `<button class="bd-chip ${st.visualStyle === s.id ? "active" : ""}" data-bd-vstyle="${s.id}">${s.name}</button>`).join("")}
              </div>
              <div class="bd-group-lbl" style="margin:4px 0 0;">圆角</div>
              <div class="bd-chip-wrap">
                ${CORNER_MODES.map(c => `<button class="bd-chip ${st.cornerMode === c.id ? "active" : ""}" data-bd-corner="${c.id}">${c.name}</button>`).join("")}
              </div>
              <div class="bd-group-lbl" style="margin:4px 0 0;">渐变</div>
              <div class="bd-chip-wrap">
                ${GRADIENT_MODES.map(g => `<button class="bd-chip ${st.gradientMode === g.id ? "active" : ""}" data-bd-grad="${g.id}">${g.name}</button>`).join("")}
              </div>
              <div class="bd-group-lbl" style="margin:4px 0 0;">主色</div>
              <div class="bd-swatches">
                ${ACCENT_SWATCHES.map(sw => {
                  const isAct = (!st.accentHex && !sw.color) || st.accentHex === sw.color;
                  const col = sw.color || resolveAccentColor(st);
                  return sw.id === "auto"
                    ? `<button class="bd-chip ${isAct ? "active" : ""}" data-bd-accent="" style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:10px;border-radius:50%;background:${col};display:inline-block;"></span>自动</button>`
                    : `<button class="bd-swatch ${isAct ? "active" : ""}" data-bd-accent="${sw.color}" title="${sw.label}" style="background:${sw.color};"></button>`;
                }).join("")}
              </div>
              <div class="bd-switch-row"><span>图纸提亮（白底去灰）</span><button class="bd-switch ${st.brightenDrawings ? "on" : ""}" id="bdSwBright"></button></div>
              <div class="bd-switch-row"><span>整页统一主色</span><button class="bd-switch ${st.tintAllAccent ? "on" : ""}" id="bdSwTint"></button></div>
            </div>
          ` : ""}
        </div>

        <div class="bd-acc">
          <button class="bd-acc-head" data-acc="color"><span>全板色彩统一<small>Color Grading</small></span><span>${st.openAcc.color ? "⌃" : "⌄"}</span></button>
          ${st.openAcc.color ? `
            <div class="bd-acc-body">
              <div class="bd-chip-wrap">
                ${COLOR_GRADES.map(g => `<button class="bd-chip ${st.colorGrade === g.id ? "active" : ""}" data-bd-grade="${g.id}">${g.name}</button>`).join("")}
              </div>
              <button class="bd-mini-btn" id="bdBtnResetTones" style="align-self:flex-start;margin-top:4px;">重置全部单图调色与羽化</button>
            </div>
          ` : ""}
        </div>
      `;

      // Bind Layer Inspector controls
      if (selImg) {
        sideBody.querySelectorAll("[data-z]").forEach(b => {
          b.onclick = () => {
            const act = b.dataset.z;
            const zs = st.items.filter(x => x.boardIdx === selImg.boardIdx).map(x => x.z ?? 1);
            const maxZ = Math.max(1, ...zs), minZ = Math.min(1, ...zs);
            if (act === "top") selImg.z = maxZ + 1;
            else if (act === "bottom") selImg.z = Math.max(0, minZ - 1);
            else if (act === "up") selImg.z = (selImg.z ?? 1) + 1;
            else if (act === "down") selImg.z = Math.max(0, (selImg.z ?? 1) - 1);
            pushHistory();
            redrawInteractiveCanvas();
          };
        });
        sideBody.querySelectorAll("[data-it-blend]").forEach(b => {
          b.onclick = () => {
            selImg.blend = b.dataset.itBlend;
            pushHistory();
            renderSidebar();
            redrawInteractiveCanvas();
          };
        });
        sideBody.querySelectorAll("[data-it-fade]").forEach(b => {
          b.onclick = () => {
            selImg.fade = b.dataset.itFade;
            pushHistory();
            renderSidebar();
            redrawInteractiveCanvas();
          };
        });
        const bindRange = (id, key, fmt) => {
          const el = sideBody.querySelector("#" + id);
          if (!el) return;
          el.oninput = () => {
            selImg[key] = parseFloat(el.value);
            if (el.nextElementSibling) el.nextElementSibling.textContent = fmt(selImg[key]);
            redrawInteractiveCanvas();
          };
          el.onchange = () => pushHistory();
        };
        bindRange("itFadeStr", "fadeStrength", v => `${Math.round(v * 100)}%`);
        bindRange("itOpacity", "opacity", v => `${Math.round(v * 100)}%`);
        bindRange("itContrast", "contrast", v => `${Math.round(v * 100)}%`);
        bindRange("itBright", "brightness", v => `${Math.round(v * 100)}%`);
        bindRange("itSat", "saturate", v => `${Math.round(v * 100)}%`);
        bindRange("itWarm", "warmth", v => `${v}`);
      } else if (selTxt) {
        const ta = sideBody.querySelector("#itTxtEdit");
        if (ta) {
          ta.oninput = () => { selTxt.text = ta.value; redrawInteractiveCanvas(); };
          ta.onchange = () => pushHistory();
        }
        const sz = sideBody.querySelector("#itTxtSize");
        if (sz) {
          sz.oninput = () => {
            selTxt.size = parseInt(sz.value, 10);
            if (sz.nextElementSibling) sz.nextElementSibling.textContent = `${selTxt.size}px`;
            redrawInteractiveCanvas();
          };
          sz.onchange = () => pushHistory();
        }
        const bd = sideBody.querySelector("#itTxtBold");
        if (bd) {
          bd.onclick = () => { selTxt.bold = !selTxt.bold; pushHistory(); renderSidebar(); redrawInteractiveCanvas(); };
        }
      }

      // Bind Accordions
      sideBody.querySelectorAll("[data-acc]").forEach(b => {
        b.onclick = () => { st.openAcc[b.dataset.acc] = !st.openAcc[b.dataset.acc]; renderSidebar(); };
      });
      const bindTextInp = (id, field) => {
        const el = sideBody.querySelector("#" + id);
        if (el) {
          el.oninput = () => { st.texts[field] = el.value; redrawInteractiveCanvas(); refreshStripThumb(st.activeBoardIdx); };
          el.onchange = () => saveDeckSafe();
        }
      };
      bindTextInp("txTitle", "title");
      bindTextInp("txSub", "subtitle");
      bindTextInp("txBody", "body");
      bindTextInp("txFooter", "footer");

      sideBody.querySelectorAll("[data-bd-font]").forEach(b => {
        b.onclick = () => { st.fontId = b.dataset.bdFont; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); refreshAllStripThumbs(); };
      });
      const tsEl = sideBody.querySelector("#bdTitleSize");
      if (tsEl) {
        tsEl.oninput = () => {
          st.titleSize = parseInt(tsEl.value, 10);
          if (tsEl.nextElementSibling) tsEl.nextElementSibling.textContent = String(st.titleSize);
          redrawInteractiveCanvas();
        };
        tsEl.onchange = () => saveDeckSafe();
      }
      const swCaps = sideBody.querySelector("#bdSwCaps");
      if (swCaps) swCaps.onclick = () => { st.showCaptions = !st.showCaptions; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); };

      sideBody.querySelectorAll("[data-bd-vstyle]").forEach(b => {
        b.onclick = () => {
          st.visualStyle = b.dataset.bdVstyle;
          // Auto-switch night contrast friendliness if user clicks 夜色
          pushHistory();
          renderSidebar();
          redrawInteractiveCanvas();
          refreshAllStripThumbs();
        };
      });
      sideBody.querySelectorAll("[data-bd-corner]").forEach(b => {
        b.onclick = () => { st.cornerMode = b.dataset.bdCorner; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); };
      });
      sideBody.querySelectorAll("[data-bd-grad]").forEach(b => {
        b.onclick = () => { st.gradientMode = b.dataset.bdGrad; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); };
      });
      sideBody.querySelectorAll("[data-bd-accent]").forEach(b => {
        b.onclick = () => { st.accentHex = b.dataset.bdAccent || null; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); refreshAllStripThumbs(); };
      });
      const swBr = sideBody.querySelector("#bdSwBright");
      if (swBr) swBr.onclick = () => { st.brightenDrawings = !st.brightenDrawings; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); };
      const swTint = sideBody.querySelector("#bdSwTint");
      if (swTint) swTint.onclick = () => { st.tintAllAccent = !st.tintAllAccent; saveDeckSafe(); renderSidebar(); redrawInteractiveCanvas(); refreshAllStripThumbs(); };

      sideBody.querySelectorAll("[data-bd-grade]").forEach(b => {
        b.onclick = () => { st.colorGrade = b.dataset.bdGrade; pushHistory(); renderSidebar(); redrawInteractiveCanvas(); refreshAllStripThumbs(); };
      });
      const btnResetTones = sideBody.querySelector("#bdBtnResetTones");
      if (btnResetTones) {
        btnResetTones.onclick = () => {
          st.items.forEach(it => {
            it.brightness = 1.0; it.contrast = 1.0; it.saturate = 1.0; it.warmth = 0; it.opacity = 1.0; it.blend = "source-over"; it.fade = "none";
          });
          st.colorGrade = "balanced";
          pushHistory();
          renderSidebar();
          redrawInteractiveCanvas();
          refreshAllStripThumbs();
        };
      }

      // Sticky Export Footer: PNG + 下载 PDF
      sideFoot.innerHTML = `
        <button class="bd-btn-back" id="bdExpPng" title="导出当前展板 2.5× 超清 PNG">PNG</button>
        <button class="bd-btn-pdf" id="bdExpPdf">下载 PDF</button>
      `;
      sideFoot.querySelector("#bdExpPng").onclick = exportCurrentPng;
      sideFoot.querySelector("#bdExpPdf").onclick = exportAllBoardsPdf;
    }

    // Export Helpers
    function renderOffscreenBoard(boardIdx, longEdgePx = 2400) {
      const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
      const scale = longEdgePx / Math.max(BW, BH);
      const cw = Math.round(BW * scale);
      const ch = Math.round(BH * scale);
      const cvs = document.createElement("canvas");
      cvs.width = cw;
      cvs.height = ch;
      const ctx = cvs.getContext("2d");
      renderBoardToCanvas(ctx, cw, ch, 1, boardIdx, st, { interactive: false, exportScale: scale });
      return cvs;
    }

    function exportCurrentPng() {
      const cvs = renderOffscreenBoard(st.activeBoardIdx, 1960);
      cvs.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `LandNap_Board_${st.activeBoardIdx + 1}_${st.paper}_${st.orientation}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }, "image/png");
    }

    async function exportAllBoardsPdf() {
      if (!NS.PDF_WRITER) return;
      const btn = sideFoot.querySelector("#bdExpPdf");
      if (btn) { btn.disabled = true; btn.textContent = "正在生成 PDF..."; }
      await new Promise(r => setTimeout(r, 16));
      try {
        const [wPt, hPt] = NS.PDF_WRITER.getPagePoints(st.paper, st.orientation);
        const pages = [];
        for (let i = 0; i < st.boardCount; i++) {
          if (btn && btn.isConnected) btn.textContent = `渲染第 ${i + 1}/${st.boardCount} 张...`;
          await new Promise(r => setTimeout(r, 12));
          pages.push({
            canvas: renderOffscreenBoard(i, 1620),
            widthPt: wPt,
            heightPt: hPt,
            jpegQuality: 0.91
          });
        }
        NS.PDF_WRITER.downloadMultiPagePdf(pages, `LandNap_展板集_${cityShort}_${st.paper}.pdf`);
      } finally {
        if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = "下载 PDF"; }
      }
    }

    // ============================================================================
    // STAGE RENDERERS FOR STEPS 1–4
    // ============================================================================
    let activeMainCvs = null;
    let activeCssW = 900, activeCssH = 636;
    let activeDpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 2));
    let activeSnapGuides = [];
    let activeSwapTarget = null;

    function redrawInteractiveCanvas() {
      if (!activeMainCvs || !activeMainCvs.isConnected) return;
      const ctx = activeMainCvs.getContext("2d");
      renderBoardToCanvas(ctx, activeCssW, activeCssH, activeDpr, st.activeBoardIdx, st, {
        interactive: true,
        selectedId: st.selectedId,
        cropItemId: st.cropItemId,
        snapGuides: activeSnapGuides,
        swapTargetId: activeSwapTarget
      });
      syncFloatingItemBar();
    }

    function syncFloatingItemBar() {
      const wrap = stageEl.querySelector("#bdCanvasWrap");
      if (!wrap) return;
      const old = wrap.querySelector(".bd-fbar");
      if (old) old.remove();

      const sel = st.items.find(x => x.id === st.selectedId && x.boardIdx === st.activeBoardIdx)
               || st.textItems.find(x => x.id === st.selectedId && x.boardIdx === st.activeBoardIdx);
      if (!sel) return;

      const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
      const sx = activeCssW / BW, sy = activeCssH / BH;
      const isText = sel.text !== undefined;
      const bar = document.createElement("div");
      bar.className = "bd-fbar";
      bar.style.left = `${Math.max(90, Math.min(activeCssW - 90, (sel.x + sel.w / 2) * sx))}px`;
      bar.style.top = `${Math.max(36, sel.y * sy - 10)}px`;

      if (isText) {
        bar.innerHTML = `
          <button data-f="edit-txt">编辑文字</button>
          <button data-f="del" class="danger">移除</button>
        `;
      } else {
        const shapeLbl = { auto: "形状·默认", rect: "形状·方形", rounded: "形状·圆角", circle: "形状·圆形" }[sel.shape || "auto"];
        const cropLbl = st.cropItemId === sel.id ? "完成裁剪" : "裁剪";
        bar.innerHTML = `
          <button data-f="shape">${shapeLbl}</button>
          <button data-f="crop">${cropLbl}</button>
          <button data-f="del" class="danger">移除</button>
        `;
      }
      wrap.appendChild(bar);

      bar.onclick = e => {
        e.stopPropagation();
        const f = e.target.dataset && e.target.dataset.f;
        if (!f) return;
        if (f === "shape" && !isText) {
          const order = ["auto", "rect", "rounded", "circle"];
          sel.shape = order[(order.indexOf(sel.shape || "auto") + 1) % order.length];
          pushHistory();
          redrawInteractiveCanvas();
        } else if (f === "crop" && !isText) {
          st.cropItemId = st.cropItemId === sel.id ? null : sel.id;
          redrawInteractiveCanvas();
        } else if (f === "edit-txt" && isText) {
          openInlineTextEditor(sel);
        } else if (f === "del") {
          st.items = st.items.filter(x => x.id !== sel.id);
          st.textItems = st.textItems.filter(x => x.id !== sel.id);
          st.selectedId = null;
          st.cropItemId = null;
          pushHistory();
          renderSidebar();
          redrawInteractiveCanvas();
          refreshStripThumb(st.activeBoardIdx);
        }
      };
    }

    function openInlineTextEditor(tItem) {
      const wrap = stageEl.querySelector("#bdCanvasWrap");
      if (!wrap) return;
      const old = wrap.querySelector(".bd-inline-editor");
      if (old) old.remove();
      const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
      const sx = activeCssW / BW, sy = activeCssH / BH;

      const ta = document.createElement("textarea");
      ta.className = "bd-inline-editor";
      ta.value = tItem.text || "";
      ta.style.left = `${tItem.x * sx}px`;
      ta.style.top = `${tItem.y * sy}px`;
      ta.style.width = `${Math.max(180, tItem.w * sx)}px`;
      ta.style.minHeight = `${Math.max(54, tItem.h * sy)}px`;
      ta.style.fontSize = `${Math.max(12, (tItem.size || 18) * sx)}px`;
      wrap.appendChild(ta);
      ta.focus();
      ta.select();

      const commit = () => {
        if (!ta.isConnected) return;
        tItem.text = ta.value;
        ta.remove();
        pushHistory();
        renderSidebar();
        redrawInteractiveCanvas();
      };
      ta.onblur = commit;
      ta.onkeydown = e => {
        if (e.key === "Escape") { e.preventDefault(); commit(); }
      };
    }

    function refreshStripThumb(bi) {
      const thumbCvs = stageEl.querySelector(`canvas[data-strip-cvs="${bi}"]`);
      if (!thumbCvs) return;
      const r = thumbCvs.width / (parseFloat(thumbCvs.style.width) || thumbCvs.width);
      renderBoardToCanvas(thumbCvs.getContext("2d"), thumbCvs.width / r, thumbCvs.height / r, r, bi, st, { interactive: false });
    }

    function refreshAllStripThumbs() {
      for (let i = 0; i < st.boardCount; i++) refreshStripThumb(i);
    }

    function renderStage() {
      stageEl.classList.toggle("bd-stage-edit", st.step === 4);

      if (st.step === 1) {
        stageEl.innerHTML = `
          <div class="bd-tray">
            <div class="bd-tray-head">
              <div>
                <span class="bd-tray-title">排版等候区</span>
                <span class="bd-tray-sub">来自场地分析、深度分析与三维体块的图解可直接点 + 加入（共 ${store.tray.length} 项）</span>
              </div>
              <div style="display:flex;gap:8px;">
                <button class="bd-mini-btn" id="bdTrayGrabSite">✨ 刷新当前场地分析</button>
                <button class="bd-chip active" id="bdTrayAll">全部加入 (${store.tray.length})</button>
              </div>
            </div>
            <div class="bd-tray-strip" id="bdTrayStrip">
              ${store.tray.length ? store.tray.map(it => `
                <div class="bd-tray-item">
                  <div class="bd-tray-thumb">
                    <img src="${it.dataUrl}" alt="${escapeHtml(it.title)}" />
                    <button class="bd-tray-add" data-tray-add="${it.uid}" title="加入本次展板">+</button>
                  </div>
                  <div class="bd-tray-name">${escapeHtml(it.title)}</div>
                  <div class="bd-tray-src">${escapeHtml(it.sourceTag)}</div>
                </div>
              `).join("") : `<div style="padding:14px 4px;font-size:12px;color:#71717a;">等候区暂无图纸，可点击右上角「✨ 刷新当前场地分析」或左侧上传本地图片。</div>`}
            </div>
          </div>

          <div class="bd-asset-grid" id="bdAssetGrid">
            ${st.assets.map((a, idx) => `
              <div class="bd-asset-card" data-ast-idx="${idx}">
                <div class="bd-asset-thumb"><img src="${a.dataUrl}" alt="${escapeHtml(a.title)}" /></div>
                <button class="bd-asset-del" data-ast-del="${idx}" title="移除">×</button>
                <input class="bd-asset-title-inp" data-ast-title="${idx}" value="${escapeHtml(a.title)}" />
                <div class="bd-asset-roles">
                  ${ROLES.map(r => `<button class="bd-role-pill ${a.role === r.id ? "active" : ""}" data-ast-role="${idx}|${r.id}">${r.name}</button>`).join("")}
                </div>
              </div>
            `).join("")}
          </div>
        `;

        stageEl.querySelector("#bdTrayGrabSite").onclick = async () => {
          st.traySeededForSite = null;
          await seedTrayFromCurrentSite(false);
        };
        stageEl.querySelector("#bdTrayAll").onclick = addAllFromTray;
        stageEl.querySelectorAll("[data-tray-add]").forEach(b => {
          b.onclick = () => addSingleFromTray(b.dataset.trayAdd);
        });
        stageEl.querySelectorAll("[data-ast-del]").forEach(b => {
          b.onclick = () => {
            const idx = parseInt(b.dataset.astDel, 10);
            const removed = st.assets.splice(idx, 1)[0];
            if (removed) st.items = st.items.filter(x => x.assetUid !== removed.uid);
            saveDeckSafe();
            renderAll();
          };
        });
        stageEl.querySelectorAll("[data-ast-title]").forEach(inp => {
          inp.oninput = () => {
            const idx = parseInt(inp.dataset.astTitle, 10);
            if (st.assets[idx]) st.assets[idx].title = inp.value;
          };
          inp.onchange = () => saveDeckSafe();
        });
        stageEl.querySelectorAll("[data-ast-role]").forEach(b => {
          b.onclick = () => {
            const [idxStr, roleId] = b.dataset.astRole.split("|");
            const idx = parseInt(idxStr, 10);
            if (st.assets[idx]) st.assets[idx].role = roleId;
            st.items = []; // regenerate when continuing
            saveDeckSafe();
            renderStage();
          };
        });
        return;
      }

      if (st.step === 2) {
        const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
        const maxH = st.boardCount > 2 ? 250 : 340;
        const scale = Math.min(340 / BW, maxH / BH);
        const cw = Math.round(BW * scale), ch = Math.round(BH * scale);
        stageEl.innerHTML = `
          <div class="bd-deck-preview" id="bdStep2Preview">
            ${Array.from({ length: st.boardCount }, (_, i) => `
              <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
                <div class="bd-preview-sheet" style="width:${cw}px;height:${ch}px;">
                  <canvas data-s2-cvs="${i}" width="${cw * 2}" height="${ch * 2}" style="width:${cw}px;height:${ch}px;display:block;"></canvas>
                </div>
                <span style="font-size:12px;font-weight:700;color:#52525b;">展板 ${i + 1}</span>
              </div>
            `).join("")}
          </div>
        `;
        for (let i = 0; i < st.boardCount; i++) {
          const c = stageEl.querySelector(`canvas[data-s2-cvs="${i}"]`);
          if (c) renderBoardToCanvas(c.getContext("2d"), cw, ch, 2, i, st, { interactive: false });
        }
        return;
      }

      if (st.step === 3) {
        const visibleCount = st.showMoreLayouts ? LAYOUT_SCHEMES.length : 12;
        const shown = LAYOUT_SCHEMES.slice(0, visibleCount);
        const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
        const thH = 120;
        const thW = Math.round((BW / BH) * thH);

        stageEl.innerHTML = `
          <div class="bd-layout-grid" id="bdLayoutGrid">
            ${shown.map(sc => `
              <div class="bd-layout-card ${st.schemeIdx === sc.idx ? "active" : ""}" data-scheme="${sc.idx}">
                <div class="bd-layout-thumbs">
                  ${Array.from({ length: Math.min(st.boardCount, 3) }, (_, bi) => `
                    <canvas data-sc-cvs="${sc.idx}|${bi}" width="${thW * 1.5}" height="${thH * 1.5}" style="width:${thW}px;height:${thH}px;"></canvas>
                  `).join("")}
                </div>
                <div class="bd-layout-meta">
                  <span class="bd-layout-name">${sc.name}</span>
                  <span class="bd-layout-arch">${sc.arch}</span>
                </div>
              </div>
            `).join("")}
          </div>
          ${!st.showMoreLayouts ? `
            <div style="text-align:center;margin-top:16px;">
              <button class="bd-btn-back" id="bdBtnMoreLayouts">显示更多方案 (${LAYOUT_SCHEMES.length - 12})</button>
            </div>
          ` : ""}
        `;

        shown.forEach(sc => {
          const previewState = Object.assign({}, st, { items: generateLayoutItems(sc.idx, st) });
          for (let bi = 0; bi < Math.min(st.boardCount, 3); bi++) {
            const c = stageEl.querySelector(`canvas[data-sc-cvs="${sc.idx}|${bi}"]`);
            if (c) renderBoardToCanvas(c.getContext("2d"), thW, thH, 1.5, bi, previewState, { interactive: false });
          }
        });

        stageEl.querySelectorAll("[data-scheme]").forEach(card => {
          card.onclick = () => {
            st.schemeIdx = parseInt(card.dataset.scheme, 10);
            st.items = generateLayoutItems(st.schemeIdx, st);
            pushHistory();
            renderAll();
          };
        });
        const moreBtn = stageEl.querySelector("#bdBtnMoreLayouts");
        if (moreBtn) {
          moreBtn.onclick = () => { st.showMoreLayouts = true; renderStage(); };
        }
        return;
      }

      // STEP 4: Interactive Studio Canvas
      const { w: BW, h: BH } = getLogicalBoardSize(st.paper, st.orientation);
      const stgRect = stageEl.getBoundingClientRect();
      const availW = Math.max(420, stgRect.width - 56);
      const availH = Math.max(320, stgRect.height - 156);
      const fitScale = Math.min(availW / BW, availH / BH);
      activeCssW = Math.round(BW * fitScale);
      activeCssH = Math.round(BH * fitScale);

      const stripH = 50;
      const stripW = Math.round((BW / BH) * stripH);

      stageEl.innerHTML = `
        <div class="bd-ebar-row">
          <div class="bd-ebar">
            <button class="bd-ebar-btn" id="bdActAddImg">+ 加图片</button>
            <button class="bd-ebar-btn" id="bdActAddTxt">T 加文字</button>
          </div>
          <div class="bd-ebar">
            <button class="bd-ebar-btn ${st.dragMode === "overlap" ? "active" : ""}" data-dragmode="overlap" title="自由拖拽到任意位置叠放（支持混合模式与淡显）">拖拽：自由叠放</button>
            <button class="bd-ebar-btn ${st.dragMode === "swap" ? "active" : ""}" data-dragmode="swap" title="拖到另一张图上自动互换框位">互换位置</button>
          </div>
          <div class="bd-ebar">
            <button class="bd-ebar-btn" id="bdActUndo" ${history.idx <= 0 ? "disabled" : ""}>↶ 撤销</button>
            <button class="bd-ebar-btn" id="bdActRedo" ${history.idx >= history.stack.length - 1 ? "disabled" : ""}>↷ 重做</button>
            <button class="bd-ebar-btn" id="bdActReAuto">↻ 重新自动排版</button>
          </div>
        </div>

        <div class="bd-canvas-outer">
          <div class="bd-canvas-wrap" id="bdCanvasWrap" style="width:${activeCssW}px;height:${activeCssH}px;">
            <canvas class="bd-main-canvas" id="bdMainCanvas" width="${Math.round(activeCssW * activeDpr)}" height="${Math.round(activeCssH * activeDpr)}" style="width:${activeCssW}px;height:${activeCssH}px;"></canvas>
          </div>
        </div>

        <div class="bd-bottom-area">
          <div class="bd-strip">
            ${Array.from({ length: st.boardCount }, (_, i) => `
              <div class="bd-strip-card ${st.activeBoardIdx === i ? "active" : ""}" data-pick-board="${i}">
                <div class="bd-strip-thumb" style="width:${stripW}px;height:${stripH}px;">
                  <canvas data-strip-cvs="${i}" width="${stripW * 2}" height="${stripH * 2}" style="width:${stripW}px;height:${stripH}px;display:block;"></canvas>
                </div>
                ${st.boardCount > 1 ? `<button class="bd-strip-del" data-del-board="${i}" title="移除该展板">×</button>` : ""}
                <span class="bd-strip-lbl">展板 ${i + 1}</span>
              </div>
            `).join("")}
            <button class="bd-strip-new" id="bdBtnAddBoard">+<br/>新展板</button>
          </div>
          <div class="bd-ehint">点击选中调叠层与淡显 · 四角缩放自动吸附对齐 · 双击图片裁剪，双击文字直接改</div>
        </div>
      `;

      activeMainCvs = stageEl.querySelector("#bdMainCanvas");
      refreshAllStripThumbs();
      redrawInteractiveCanvas();
      bindCanvasEvents(activeMainCvs, BW, BH);

      // Top Ebar Actions
      stageEl.querySelector("#bdActAddImg").onclick = () => { fileAddToCanvas = true; fileInp.click(); };
      stageEl.querySelector("#bdActAddTxt").onclick = () => {
        const nt = {
          id: `txt_${Date.now()}`,
          boardIdx: st.activeBoardIdx,
          x: Math.round(BW * 0.06),
          y: Math.round(BH * 0.80),
          w: Math.round(BW * 0.32),
          h: 44,
          size: 20,
          bold: true,
          color: null,
          text: "标题注释 · 双击编辑文字"
        };
        st.textItems.push(nt);
        st.selectedId = nt.id;
        pushHistory();
        renderSidebar();
        redrawInteractiveCanvas();
        openInlineTextEditor(nt);
      };

      stageEl.querySelectorAll("[data-dragmode]").forEach(b => {
        b.onclick = () => {
          st.dragMode = b.dataset.dragmode;
          stageEl.querySelectorAll("[data-dragmode]").forEach(x => x.classList.toggle("active", x === b));
        };
      });

      stageEl.querySelector("#bdActUndo").onclick = () => applyUndoRedo(-1);
      stageEl.querySelector("#bdActRedo").onclick = () => applyUndoRedo(1);
      stageEl.querySelector("#bdActReAuto").onclick = () => {
        st.items = generateLayoutItems(st.schemeIdx, st);
        st.selectedId = null;
        st.cropItemId = null;
        pushHistory();
        renderAll();
      };

      stageEl.querySelectorAll("[data-pick-board]").forEach(el => {
        el.onclick = e => {
          if (e.target.closest("[data-del-board]")) return;
          st.activeBoardIdx = parseInt(el.dataset.pickBoard, 10);
          st.selectedId = null;
          st.cropItemId = null;
          renderStage();
          renderSidebar();
        };
      });
      stageEl.querySelectorAll("[data-del-board]").forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          if (st.boardCount <= 1) return;
          const delIdx = parseInt(btn.dataset.delBoard, 10);
          st.items = st.items.filter(x => x.boardIdx !== delIdx).map(x => {
            if (x.boardIdx > delIdx) x.boardIdx--;
            return x;
          });
          st.textItems = st.textItems.filter(x => x.boardIdx !== delIdx).map(x => {
            if (x.boardIdx > delIdx) x.boardIdx--;
            return x;
          });
          st.boardCount--;
          st.activeBoardIdx = Math.max(0, Math.min(st.activeBoardIdx, st.boardCount - 1));
          pushHistory();
          renderAll();
        };
      });
      stageEl.querySelector("#bdBtnAddBoard").onclick = () => {
        if (st.boardCount >= 6) return;
        st.boardCount++;
        st.activeBoardIdx = st.boardCount - 1;
        pushHistory();
        renderAll();
      };
    }

    function bindCanvasEvents(cvs, BW, BH) {
      let dragState = null;

      function ptToBoard(e) {
        const r = cvs.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * BW, ((e.clientY - r.top) / r.height) * BH];
      }

      function hitCorner(item, bx, by) {
        const tol = 18;
        const corners = [
          { k: "nw", x: item.x, y: item.y },
          { k: "ne", x: item.x + item.w, y: item.y },
          { k: "sw", x: item.x, y: item.y + item.h },
          { k: "se", x: item.x + item.w, y: item.y + item.h }
        ];
        for (const c of corners) {
          if (Math.abs(bx - c.x) <= tol && Math.abs(by - c.y) <= tol) return c.k;
        }
        return null;
      }

      function findHitItem(bx, by) {
        const texts = st.textItems.filter(t => t.boardIdx === st.activeBoardIdx);
        for (let i = texts.length - 1; i >= 0; i--) {
          const t = texts[i];
          if (bx >= t.x && bx <= t.x + t.w && by >= t.y && by <= t.y + t.h) return t;
        }
        const imgs = st.items.filter(x => x.boardIdx === st.activeBoardIdx).slice().sort((a, b) => (b.z ?? 1) - (a.z ?? 1));
        for (const it of imgs) {
          if (bx >= it.x && bx <= it.x + it.w && by >= it.y && by <= it.y + it.h) return it;
        }
        return null;
      }

      function snapCoord(val, axisTargets, tol = 10) {
        for (const t of axisTargets) {
          if (Math.abs(val - t) <= tol) return { v: t, snapped: t };
        }
        return { v: val, snapped: null };
      }

      cvs.onmousedown = e => {
        const [bx, by] = ptToBoard(e);
        const currSel = st.items.find(x => x.id === st.selectedId && x.boardIdx === st.activeBoardIdx)
                     || st.textItems.find(x => x.id === st.selectedId && x.boardIdx === st.activeBoardIdx);

        if (currSel) {
          if (st.cropItemId === currSel.id && currSel.cropX != null) {
            dragState = {
              mode: "crop-pan", item: currSel, sx: bx, sy: by,
              origCx: currSel.cropX ?? 0.5, origCy: currSel.cropY ?? 0.5
            };
            return;
          }
          const ck = hitCorner(currSel, bx, by);
          if (ck) {
            dragState = {
              mode: "resize", corner: ck, item: currSel, sx: bx, sy: by,
              ox: currSel.x, oy: currSel.y, ow: currSel.w, oh: currSel.h
            };
            return;
          }
        }

        const hit = findHitItem(bx, by);
        if (hit) {
          if (st.cropItemId && st.cropItemId !== hit.id) st.cropItemId = null;
          st.selectedId = hit.id;
          dragState = {
            mode: "move", item: hit, sx: bx, sy: by,
            ox: hit.x, oy: hit.y, moved: false
          };
          renderSidebar();
          redrawInteractiveCanvas();
        } else {
          st.selectedId = null;
          st.cropItemId = null;
          renderSidebar();
          redrawInteractiveCanvas();
        }
      };

      cvs.ondblclick = e => {
        const [bx, by] = ptToBoard(e);
        const hit = findHitItem(bx, by);
        if (!hit) return;
        st.selectedId = hit.id;
        if (hit.text !== undefined) {
          openInlineTextEditor(hit);
        } else {
          st.cropItemId = st.cropItemId === hit.id ? null : hit.id;
          redrawInteractiveCanvas();
        }
      };

      cvs.onwheel = e => {
        if (!st.cropItemId) return;
        const it = st.items.find(x => x.id === st.cropItemId && x.boardIdx === st.activeBoardIdx);
        if (!it) return;
        e.preventDefault();
        it.cropZoom = Math.max(1.0, Math.min(3.5, (it.cropZoom || 1) + (e.deltaY < 0 ? 0.1 : -0.1)));
        redrawInteractiveCanvas();
      };

      window.addEventListener("mousemove", e => {
        if (!dragState || !cvs.isConnected) return;
        const [bx, by] = ptToBoard(e);
        const dx = bx - dragState.sx, dy = by - dragState.sy;
        const it = dragState.item;
        activeSnapGuides = [];
        activeSwapTarget = null;

        if (dragState.mode === "crop-pan") {
          it.cropX = Math.max(0, Math.min(1, dragState.origCx - dx / Math.max(80, it.w)));
          it.cropY = Math.max(0, Math.min(1, dragState.origCy - dy / Math.max(80, it.h)));
          redrawInteractiveCanvas();
          return;
        }

        const padX = Math.round(BW * 0.048);
        const xTargets = [padX, BW / 2, BW - padX];
        const yTargets = [padX, BH / 2, BH - padX];
        st.items.filter(o => o.boardIdx === st.activeBoardIdx && o.id !== it.id).forEach(o => {
          xTargets.push(o.x, o.x + o.w);
          yTargets.push(o.y, o.y + o.h);
        });

        if (dragState.mode === "move") {
          if (Math.hypot(dx, dy) > 4) dragState.moved = true;
          const spX = snapCoord(dragState.ox + dx, xTargets, 10);
          const spY = snapCoord(dragState.oy + dy, yTargets, 10);
          it.x = spX.v;
          it.y = spY.v;
          if (spX.snapped != null) activeSnapGuides.push({ x: spX.snapped });
          if (spY.snapped != null) activeSnapGuides.push({ y: spY.snapped });

          if (st.dragMode === "swap" && it.text === undefined) {
            const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
            const other = st.items.find(o => o.boardIdx === st.activeBoardIdx && o.id !== it.id && cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h);
            if (other) activeSwapTarget = other.id;
          }
          redrawInteractiveCanvas();
          return;
        }

        if (dragState.mode === "resize") {
          dragState.moved = true;
          const ck = dragState.corner;
          let nx = dragState.ox, ny = dragState.oy, nw = dragState.ow, nh = dragState.oh;
          if (ck.includes("e")) {
            const sp = snapCoord(dragState.ox + dragState.ow + dx, xTargets, 9);
            nw = Math.max(48, sp.v - dragState.ox);
            if (sp.snapped != null) activeSnapGuides.push({ x: sp.snapped });
          }
          if (ck.includes("s")) {
            const sp = snapCoord(dragState.oy + dragState.oh + dy, yTargets, 9);
            nh = Math.max(36, sp.v - dragState.oy);
            if (sp.snapped != null) activeSnapGuides.push({ y: sp.snapped });
          }
          if (ck.includes("w")) {
            const sp = snapCoord(dragState.ox + dx, xTargets, 9);
            const right = dragState.ox + dragState.ow;
            nx = Math.min(right - 48, sp.v);
            nw = right - nx;
            if (sp.snapped != null) activeSnapGuides.push({ x: sp.snapped });
          }
          if (ck.includes("n")) {
            const sp = snapCoord(dragState.oy + dy, yTargets, 9);
            const bot = dragState.oy + dragState.oh;
            ny = Math.min(bot - 36, sp.v);
            nh = bot - ny;
            if (sp.snapped != null) activeSnapGuides.push({ y: sp.snapped });
          }
          it.x = nx; it.y = ny; it.w = nw; it.h = nh;
          redrawInteractiveCanvas();
        }
      }, { signal: sig });

      window.addEventListener("mouseup", () => {
        if (!dragState) return;
        const d = dragState;
        dragState = null;

        if (activeSwapTarget && d.mode === "move" && d.moved) {
          const other = st.items.find(o => o.id === activeSwapTarget);
          if (other) {
            d.item.x = other.x; d.item.y = other.y; d.item.w = other.w; d.item.h = other.h;
            other.x = d.ox; other.y = d.oy; other.w = d.ow; other.h = d.oh;
          }
        }
        activeSnapGuides = [];
        activeSwapTarget = null;
        if (d.moved || d.mode === "crop-pan") {
          pushHistory();
          refreshStripThumb(st.activeBoardIdx);
          renderSidebar();
        }
        redrawInteractiveCanvas();
      }, { signal: sig });
    }

    // Keyboard Undo / Redo / Escape when inside Step 4
    window.addEventListener("keydown", e => {
      if (!host.isConnected || st.step !== 4) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        applyUndoRedo(e.shiftKey ? 1 : -1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        applyUndoRedo(1);
      } else if (e.key === "Escape" && st.cropItemId) {
        st.cropItemId = null;
        redrawInteractiveCanvas();
      }
    }, { signal: sig });

    window.addEventListener("resize", () => {
      if (host.isConnected && st.step === 4) renderStage();
    }, { signal: sig });

    function renderAll() {
      renderSidebar();
      renderStage();
      updateRailBadge();
    }

    // Initial boot: rehydrate assets & tray from IndexedDB cleanly across page reloads!
    (async () => {
      const [savedAssetsMap, savedTray] = await Promise.all([idbGet("assets_v1"), idbGet("tray_v1")]);
      if (Array.isArray(savedTray) && savedTray.length && store.tray.length === 0) {
        store.tray.push(...savedTray);
        await Promise.all(store.tray.map(t => loadImageEl(t.dataUrl).catch(() => null)));
        updateRailBadge();
      }
      if (savedAssetsMap && Array.isArray(st.assets) && st.assets.length) {
        st.assets.forEach(a => {
          if (!a.dataUrl && savedAssetsMap[a.uid]) a.dataUrl = savedAssetsMap[a.uid];
        });
      }
      st.assets = (st.assets || []).filter(a => !!a.dataUrl);
      const validUids = new Set(st.assets.map(a => a.uid));
      st.items = (st.items || []).filter(it => validUids.has(it.assetUid));
      if (st.assets.length === 0 && st.step > 1) st.step = 1;

      await Promise.all(st.assets.map(a => loadImageEl(a.dataUrl).catch(() => null)));
      pushHistory();
      renderAll();
      seedTrayFromCurrentSite(false);
    })();
  };
})(window.LandNap);
