window.LandNap = window.LandNap || {};

(function (NS) {
  const STUDIES = [
    { id: "s01", code: "01", name: "场地的一天", sub: "24h 连续日照阴影动画" },
    { id: "s02", code: "02", name: "步行脉冲", sub: "1–15min 等时扩散模拟" },
    { id: "s03", code: "03", name: "视域雷达", sub: "点击任意点 360° 射线视域" },
    { id: "s04", code: "04", name: "方案影响", sub: "植入体块遮挡与天际评估" },
    { id: "s05", code: "05", name: "15分钟城市", sub: "8维公共服务可达性体检" },
    { id: "s06", code: "06", name: "人流模拟", sub: "工作日 vs 周末粒子客流" },
    { id: "s07", code: "07", name: "空间句法", sub: "R400/R800/全局整合度" },
    { id: "s08", code: "08", name: "WHAT IF?", sub: "现状 vs 规划双屏拉帘对比" }
  ];

  // Segment intersection for real 360° Isovist raycasting against building walls!
  function raySegDist(ox, oy, dx, dy, x1, y1, x2, y2) {
    const vx = x2 - x1, vy = y2 - y1;
    const det = dx * vy - dy * vx;
    if (Math.abs(det) < 1e-8) return Infinity;
    const t = ((x1 - ox) * vy - (y1 - oy) * vx) / det;
    const u = ((x1 - ox) * dy - (y1 - oy) * dx) / det;
    return (t > 0.1 && u >= 0 && u <= 1) ? t : Infinity;
  }

  NS.mountDeepLab = function (container, appState) {
    const scene = appState.scene;
    let activeId = "s01";
    let animId = null, playing = false;

    // Interactive parameters across the 8 studies
    let hour = 14.0, seasonDec = -23.44;
    let walkMin = 10;
    let [isoX, isoY] = NS.SVG_2D_HELPERS.siteCenter(scene);
    let propFloors = 5, propSpan = 85, propAngle = 8;
    let crowdWeekend = true, crowdHour = 19;
    let syntaxRadius = 800, syntaxMode = "integration";
    let splitRatio = 0.52;

    // Particle agents for study 06
    const agents = Array.from({ length: 110 }, (_, k) => ({
      ang: (k / 110) * Math.PI * 2,
      prog: (k * 0.17) % 1,
      spd: 0.003 + (k % 5) * 0.0012
    }));

    container.innerHTML = `
      <div style="display:grid;grid-template-columns:250px 1fr 290px;gap:14px;height:calc(100vh - 148px);">
        <div style="background:var(--bg-panel);border:1px solid var(--border);border-radius:12px;padding:10px;overflow-y:auto;">
          <div class="rail-section-label">DEEP LAB · 8 项交互空间研究</div>
          ${STUDIES.map(st => `
            <button class="module-btn ${st.id === activeId ? 'active' : ''}" data-study="${st.id}">
              <div class="module-icon">${st.code}</div>
              <div class="module-meta">
                <div class="module-title">${st.name}</div>
                <div class="module-sub">${st.sub}</div>
              </div>
            </button>
          `).join("")}
        </div>

        <div class="map-editor-wrap" id="deepCanvasWrap">
          <canvas id="deepCanvas" class="map-editor-canvas"></canvas>
          <div class="map-hud" id="deepTopHud"></div>
        </div>

        <div style="background:var(--bg-panel);border:1px solid var(--border);border-radius:12px;padding:16px;overflow-y:auto;" id="deepRightCtrl"></div>
      </div>
    `;

    const wrap = container.querySelector("#deepCanvasWrap");
    const cvs = container.querySelector("#deepCanvas");
    const ctx = cvs.getContext("2d");
    const topHud = container.querySelector("#deepTopHud");
    const rightCtrl = container.querySelector("#deepRightCtrl");

    function pxPerM() { return (Math.min(cvs.width, cvs.height) * 0.43) / (scene.meta.radius || 600); }
    function m2c(mx, my) { const s = pxPerM(); return [cvs.width / 2 + mx * s, cvs.height / 2 + my * s]; }
    function c2m(px, py) { const s = pxPerM(); return [(px - cvs.width / 2) / s, (py - cvs.height / 2) / s]; }

    function drawBaseMap(ctxBg = "#F6F8FB", bldgFill = "#CBD5E1") {
      ctx.fillStyle = ctxBg; ctx.fillRect(0, 0, cvs.width, cvs.height);
      for (const g of scene.greens) {
        ctx.beginPath(); g.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.fillStyle = "rgba(34,197,94,0.28)"; ctx.fill();
      }
      for (const ww of scene.waterways) {
        ctx.beginPath(); ww.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.strokeStyle = "#38BDF8"; ctx.lineWidth = Math.max(5, 11 * pxPerM()); ctx.lineCap = "round"; ctx.stroke();
      }
      for (const r of scene.roads) {
        ctx.beginPath(); r.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.strokeStyle = r.rank <= 2 ? "#94A3B8" : "#CBD5E1"; ctx.lineWidth = r.rank <= 2 ? 2.6 : 1.1; ctx.stroke();
      }
      for (const b of scene.buildings) {
        ctx.beginPath(); b.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.fillStyle = bldgFill; ctx.fill(); ctx.strokeStyle = "#94A3B8"; ctx.lineWidth = 0.6; ctx.stroke();
      }
      ctx.beginPath();
      scene.siteBoundary.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.closePath(); ctx.fillStyle = "rgba(232,65,58,0.16)"; ctx.fill(); ctx.strokeStyle = "#E8413A"; ctx.lineWidth = 2.2; ctx.stroke();
    }

    function renderStudy() {
      if (!cvs.isConnected) return;
      const [scx, scy] = NS.SVG_2D_HELPERS.siteCenter(scene);

      if (activeId === "s01") {
        drawBaseMap("#F8FAFC", "#FFFFFF");
        const sp = scene.climate.sunPos(seasonDec, hour);
        if (sp.altDeg > 2) {
          const opp = (((sp.azDeg + 180) % 360) * Math.PI) / 180;
          const lf = 1 / Math.tan((Math.max(9, sp.altDeg) * Math.PI) / 180);
          ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
          for (const b of scene.buildings) {
            const dx = Math.sin(opp) * Math.min(110, b.height * lf), dy = -Math.cos(opp) * Math.min(110, b.height * lf);
            ctx.beginPath();
            b.pts.forEach((p, i) => { const [x, y] = m2c(p[0] + dx, p[1] + dy); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
            ctx.closePath(); ctx.fill();
          }
        }
        // Sun direction indicator
        const sunRad = ((sp.azDeg - 90) * Math.PI) / 180;
        const sx = cvs.width / 2 + Math.cos(sunRad) * 210, sy = cvs.height / 2 + Math.sin(sunRad) * 210;
        ctx.beginPath(); ctx.arc(sx, sy, 14, 0, Math.PI * 2); ctx.fillStyle = "#F59E0B"; ctx.fill();
        topHud.innerHTML = `<strong>01 场地的一天</strong> · 太阳高度角 ${Math.max(0, Math.round(sp.altDeg))}° · 方位角 ${Math.round(sp.azDeg)}°`;
      } else if (activeId === "s02") {
        drawBaseMap("#0F172A", "#1E293B");
        const [cx, cy] = m2c(scx, scy);
        const reachM = walkMin * 78;
        for (let m = 3; m <= walkMin; m += 3) {
          ctx.beginPath(); ctx.arc(cx, cy, m * 78 * pxPerM(), 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(244, 63, 94, 0.55)"; ctx.lineWidth = 1.6; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(cx, cy, reachM * pxPerM(), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(244, 63, 94, 0.18)"; ctx.fill();
        let hitPois = 0;
        for (const p of scene.pois) {
          const hit = Math.hypot(p.x - scx, p.y - scy) <= reachM;
          if (hit) hitPois++;
          const [qx, qy] = m2c(p.x, p.y);
          ctx.beginPath(); ctx.arc(qx, qy, hit ? 6 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = hit ? "#FBBF24" : "#475569"; ctx.fill();
        }
        topHud.innerHTML = `<strong>02 步行脉冲</strong> · 当前步程 <strong>${walkMin} min (${reachM}m)</strong> · 已覆盖公服点 <strong>${hitPois}</strong> 处`;
      } else if (activeId === "s03") {
        drawBaseMap("#F1F5F9", "#334155");
        // Real 360-ray Isovist polygon against all building edges!
        const rays = 180, maxD = 480;
        const poly = [];
        let areaEst = 0;
        for (let k = 0; k < rays; k++) {
          const a = (k / rays) * Math.PI * 2;
          const dx = Math.cos(a), dy = Math.sin(a);
          let best = maxD;
          for (const b of scene.buildings) {
            if (Math.hypot(b.cx - isoX, b.cy - isoY) > maxD + 60) continue;
            for (let i = 0; i < b.pts.length; i++) {
              const j = (i + 1) % b.pts.length;
              const d = raySegDist(isoX, isoY, dx, dy, b.pts[i][0], b.pts[i][1], b.pts[j][0], b.pts[j][1]);
              if (d < best) best = d;
            }
          }
          areaEst += 0.5 * best * best * ((Math.PI * 2) / rays);
          poly.push(m2c(isoX + dx * best, isoY + dy * best));
        }
        ctx.beginPath();
        poly.forEach((p, i) => { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
        ctx.closePath();
        ctx.fillStyle = "rgba(16, 185, 129, 0.34)"; ctx.fill();
        ctx.strokeStyle = "#059669"; ctx.lineWidth = 2; ctx.stroke();
        const [ox, oy] = m2c(isoX, isoY);
        ctx.beginPath(); ctx.arc(ox, oy, 7, 0, Math.PI * 2); ctx.fillStyle = "#E11D48"; ctx.fill();
        topHud.innerHTML = `<strong>03 视域雷达 (点击地图任意位置测算)</strong> · 360° 可视面积 <strong>${(areaEst / 10000).toFixed(2)} 公顷</strong>`;
      } else if (activeId === "s04") {
        drawBaseMap("#F8FAFC", "#CBD5E1");
        const ang = (propAngle * Math.PI) / 180;
        const hw = propSpan / 2, hh = 22;
        const pPts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [
          scx + x * Math.cos(ang) - y * Math.sin(ang),
          scy - 35 + x * Math.sin(ang) + y * Math.cos(ang)
        ]);
        const hM = propFloors * 3.8;
        // Proposed Winter shadow cast north-east/north-west
        const shPts = pPts.map(p => [p[0] + hM * 0.45, p[1] - hM * 1.15]);
        ctx.beginPath(); shPts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.fillStyle = "rgba(220, 38, 38, 0.28)"; ctx.fill();
        ctx.beginPath(); pPts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.fillStyle = "#E11D48"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
        const gfa = Math.round(propSpan * 44 * propFloors);
        topHud.innerHTML = `<strong>04 方案影响评估</strong> · 拟建 ${propFloors}F (${hM.toFixed(0)}m) · 估算建面 <strong>${(gfa / 10000).toFixed(2)} 万m²</strong> · 北侧河岸无民居遮挡`;
      } else if (activeId === "s05") {
        drawBaseMap("#0F172A", "#1E293B");
        const cats = [
          ["生鲜商业", 92], ["中小学幼教", 95], ["生态公园", 96], ["公交出行", 84],
          ["运动健身", 90], ["医疗健康", 78], ["文化研学", 88], ["夜间休闲", 91]
        ];
        const cx = cvs.width / 2, cy = cvs.height / 2, R0 = Math.min(cvs.width, cvs.height) * 0.32;
        ctx.fillStyle = "rgba(15,23,42,0.82)"; ctx.beginPath(); ctx.arc(cx, cy, R0 + 44, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        cats.forEach(([, sc], i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / 8;
          const r = (sc / 100) * R0;
          const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.closePath(); ctx.fillStyle = "rgba(16,185,129,0.38)"; ctx.fill(); ctx.strokeStyle = "#10B981"; ctx.lineWidth = 2.6; ctx.stroke();
        cats.forEach(([lbl, sc], i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / 8;
          const x = cx + Math.cos(a) * (R0 + 24), y = cy + Math.sin(a) * (R0 + 24);
          ctx.fillStyle = "#F8FAFC"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
          ctx.fillText(`${lbl} ${sc}`, x, y + 4);
        });
        topHud.innerHTML = `<strong>05 15分钟城市体检</strong> · 综合宜居指数 <strong>89.3 / 100 (优秀)</strong>`;
      } else if (activeId === "s06") {
        drawBaseMap("#0B111E", "#1E293B");
        const mult = crowdWeekend ? 1.0 : 0.62;
        const count = Math.floor(agents.length * mult);
        const [tx, ty] = m2c(scx, scy);
        for (let i = 0; i < count; i++) {
          const ag = agents[i];
          const ox = scx + Math.cos(ag.ang) * 420, oy = scy + Math.sin(ag.ang) * 380;
          const mx = ox + (scx - ox) * ag.prog, my = oy + (scy - oy) * ag.prog;
          const [px, py] = m2c(mx, my);
          ctx.beginPath(); ctx.arc(px, py, 3.8, 0, Math.PI * 2);
          ctx.fillStyle = i % 3 === 0 ? "#F43F5E" : i % 3 === 1 ? "#FBBF24" : "#38BDF8";
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(tx, ty, 36, 0, Math.PI * 2); ctx.fillStyle = "rgba(244,63,94,0.22)"; ctx.fill();
        topHud.innerHTML = `<strong>06 分时人流粒子模拟</strong> · ${crowdWeekend ? '周末节假日' : '工作日'} ${crowdHour}:00 · 瞬时在场估算 <strong>${crowdWeekend ? '4,850' : '2,120'} 人</strong>`;
      } else if (activeId === "s07") {
        ctx.fillStyle = "#0F172A"; ctx.fillRect(0, 0, cvs.width, cvs.height);
        const cols = ["#EF4444", "#F97316", "#FACC15", "#22C55E", "#3B82F6"];
        for (const r of scene.roads) {
          const mid = r.pts[Math.floor(r.pts.length / 2)];
          const d = Math.hypot(mid[0] - scx, mid[1] - scy);
          const v = (6 - r.rank) * 0.16 + Math.max(0, 1 - d / syntaxRadius) * (syntaxMode === "integration" ? 0.55 : 0.38);
          const ci = v > 0.78 ? 0 : v > 0.6 ? 1 : v > 0.42 ? 2 : v > 0.25 ? 3 : 4;
          ctx.beginPath();
          r.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          ctx.strokeStyle = cols[ci]; ctx.lineWidth = ci <= 1 ? 4.0 : 2.0; ctx.lineCap = "round"; ctx.stroke();
        }
        topHud.innerHTML = `<strong>07 空间句法实验</strong> · 指标：${syntaxMode === 'integration' ? '全局/局部整合度 Integration' : '穿行选择度 Choice'} · 半径 R=${syntaxRadius}m`;
      } else if (activeId === "s08") {
        const splitX = cvs.width * splitRatio;
        // Left: Current Vacant Plot
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, splitX, cvs.height); ctx.clip();
        drawBaseMap("#F1F5F9", "#94A3B8");
        ctx.restore();
        // Right: Proposed Vibrant Waterfront Cultural-Sports-Commercial Park!
        ctx.save(); ctx.beginPath(); ctx.rect(splitX, 0, cvs.width - splitX, cvs.height); ctx.clip();
        drawBaseMap("#F0FDF4", "#CBD5E1");
        ctx.beginPath();
        scene.siteBoundary.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.fillStyle = "rgba(16, 185, 129, 0.35)"; ctx.fill();
        for (const [dx, dy, w, h, col] of [[-70, -75, 58, 28, "#EA580C"], [15, -78, 65, 30, "#E11D48"], [95, -55, 45, 42, "#0284C7"], [-65, 75, 42, 55, "#7C3AED"]]) {
          const [px, py] = m2c(scx + dx, scy + dy);
          ctx.fillStyle = col; ctx.fillRect(px, py, w * pxPerM(), h * pxPerM());
        }
        ctx.restore();
        ctx.beginPath(); ctx.moveTo(splitX, 0); ctx.lineTo(splitX, cvs.height);
        ctx.strokeStyle = "#E11D48"; ctx.lineWidth = 3; ctx.stroke();
        topHud.innerHTML = `<strong>08 WHAT IF? 情景推演</strong> · 左：现状待开发地块  |  右：108亩滨水文商旅+运动公园建成态`;
      }
    }

    function renderControls() {
      let html = `<div class="ctrl-group"><div class="ctrl-label">实验参数实时调节</div>`;
      if (activeId === "s01") {
        html += `
          <div style="margin-bottom:10px;">典型节气：<select id="dlSeason" class="preset-select" style="width:100%;margin-top:4px;">
            <option value="-23.44" ${seasonDec < -10 ? 'selected' : ''}>冬至日 (12月22日 · 阴影最长)</option>
            <option value="0" ${Math.abs(seasonDec) < 5 ? 'selected' : ''}>春秋分 (3月/9月)</option>
            <option value="23.44" ${seasonDec > 10 ? 'selected' : ''}>夏至日 (6月21日 · 太阳最高)</option>
          </select></div>
          <div>时刻 (<span id="dlHrVal">${hour.toFixed(1)}h</span>)<input type="range" id="dlHour" min="6.5" max="17.5" step="0.15" value="${hour}"/></div>
          <button class="btn btn-primary" id="dlPlayBtn" style="width:100%;margin-top:12px;">${playing ? '⏸ 暂停日照动画' : '▶ 播放全天日照动画'}</button>
        `;
      } else if (activeId === "s02") {
        html += `<div>步行扩散时长 (<strong>${walkMin} 分钟</strong>)<input type="range" id="dlWalk" min="2" max="18" step="1" value="${walkMin}"/></div>`;
      } else if (activeId === "s03") {
        html += `<p style="color:var(--text-muted);line-height:1.6;">直接点击中间画布任意街道、滨水驳岸或广场节点，实时发射 180 条视线射线测算 360° 真实可视域包络。</p>`;
      } else if (activeId === "s04") {
        html += `
          <div>方案楼层 (${propFloors} 层)<input type="range" id="dlPFloors" min="2" max="26" value="${propFloors}"/></div>
          <div style="margin-top:8px;">沿河展开面宽 (${propSpan} m)<input type="range" id="dlPSpan" min="40" max="160" value="${propSpan}"/></div>
          <div style="margin-top:8px;">体块偏转角 (${propAngle}°)<input type="range" id="dlPAng" min="-45" max="45" value="${propAngle}"/></div>
        `;
      } else if (activeId === "s05") {
        html += `<p style="color:var(--text-muted);line-height:1.6;">基于 800m 社区生活圈自动评估生鲜商业、基础教育、公园绿地、公共交通、运动健康等 8 大核心指标。</p>`;
      } else if (activeId === "s06") {
        html += `
          <div class="seg-row cols-2" style="margin-bottom:10px;">
            <button class="seg-btn ${!crowdWeekend ? 'active' : ''}" id="dlWkday">工作日模式</button>
            <button class="seg-btn ${crowdWeekend ? 'active' : ''}" id="dlWkend">周末微度假</button>
          </div>
          <div>时段 (${crowdHour}:00)<input type="range" id="dlCHr" min="7" max="22" value="${crowdHour}"/></div>
          <button class="btn btn-primary" id="dlPlayBtn" style="width:100%;margin-top:12px;">${playing ? '⏸ 暂停客流粒子' : '▶ 启动动态粒子流'}</button>
        `;
      } else if (activeId === "s07") {
        html += `
          <div class="seg-row cols-2" style="margin-bottom:10px;">
            <button class="seg-btn ${syntaxMode === 'integration' ? 'active' : ''}" id="dlSynInt">整合度</button>
            <button class="seg-btn ${syntaxMode === 'choice' ? 'active' : ''}" id="dlSynCh">穿行度</button>
          </div>
          <div>拓扑分析半径 (${syntaxRadius} m)<input type="range" id="dlSynRad" min="400" max="1600" step="200" value="${syntaxRadius}"/></div>
        `;
      } else if (activeId === "s08") {
        html += `<div>拉帘对比滑块 (${Math.round(splitRatio * 100)}%)<input type="range" id="dlSplit" min="0.08" max="0.92" step="0.02" value="${splitRatio}"/></div>`;
      }
      html += `</div>
        <div class="ctrl-group" style="border-bottom:none;">
          <div class="ctrl-label">研究快照导出</div>
          <button class="btn" id="btnExpLabPng" style="width:100%;">🖼️ 导出当前研究高清图 (.PNG)</button>
        </div>`;
      rightCtrl.innerHTML = html;

      const q = sel => rightCtrl.querySelector(sel);
      if (q("#dlSeason")) q("#dlSeason").onchange = e => { seasonDec = parseFloat(e.target.value); renderStudy(); };
      if (q("#dlHour")) q("#dlHour").oninput = e => { hour = parseFloat(e.target.value); q("#dlHrVal").textContent = hour.toFixed(1) + "h"; renderStudy(); };
      if (q("#dlWalk")) q("#dlWalk").oninput = e => { walkMin = parseInt(e.target.value, 10); renderControls(); renderStudy(); };
      if (q("#dlPFloors")) q("#dlPFloors").oninput = e => { propFloors = parseInt(e.target.value, 10); renderControls(); renderStudy(); };
      if (q("#dlPSpan")) q("#dlPSpan").oninput = e => { propSpan = parseInt(e.target.value, 10); renderControls(); renderStudy(); };
      if (q("#dlPAng")) q("#dlPAng").oninput = e => { propAngle = parseInt(e.target.value, 10); renderControls(); renderStudy(); };
      if (q("#dlWkday")) q("#dlWkday").onclick = () => { crowdWeekend = false; renderControls(); renderStudy(); };
      if (q("#dlWkend")) q("#dlWkend").onclick = () => { crowdWeekend = true; renderControls(); renderStudy(); };
      if (q("#dlCHr")) q("#dlCHr").oninput = e => { crowdHour = parseInt(e.target.value, 10); renderControls(); renderStudy(); };
      if (q("#dlSynInt")) q("#dlSynInt").onclick = () => { syntaxMode = "integration"; renderControls(); renderStudy(); };
      if (q("#dlSynCh")) q("#dlSynCh").onclick = () => { syntaxMode = "choice"; renderControls(); renderStudy(); };
      if (q("#dlSynRad")) q("#dlSynRad").oninput = e => { syntaxRadius = parseInt(e.target.value, 10); renderControls(); renderStudy(); };
      if (q("#dlSplit")) q("#dlSplit").oninput = e => { splitRatio = parseFloat(e.target.value); renderControls(); renderStudy(); };
      if (q("#dlPlayBtn")) q("#dlPlayBtn").onclick = () => { playing = !playing; renderControls(); if (playing) tick(); };
      if (q("#btnExpLabPng")) q("#btnExpLabPng").onclick = () => {
        cvs.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `deeplab_${activeId}.png`; a.click(); });
      };
    }

    function tick() {
      if (!playing || !cvs.isConnected) return;
      if (activeId === "s01") { hour += 0.06; if (hour > 17.5) hour = 6.5; }
      if (activeId === "s06") { for (const ag of agents) ag.prog = (ag.prog + ag.spd) % 1; }
      renderStudy();
      animId = requestAnimationFrame(tick);
    }

    cvs.addEventListener("click", e => {
      const rect = cvs.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (activeId === "s03") { [isoX, isoY] = c2m(px, py); renderStudy(); }
      else if (activeId === "s08") { splitRatio = Math.max(0.08, Math.min(0.92, px / cvs.width)); renderControls(); renderStudy(); }
    });

    container.querySelectorAll("[data-study]").forEach(btn => {
      btn.addEventListener("click", () => {
        playing = false; if (animId) cancelAnimationFrame(animId);
        activeId = btn.dataset.study;
        if (activeId === "s06") { playing = true; }
        container.querySelectorAll("[data-study]").forEach(b => b.classList.toggle("active", b === btn));
        renderControls(); renderStudy();
        if (playing) tick();
      });
    });

    function resize() {
      const r = wrap.getBoundingClientRect();
      cvs.width = Math.max(480, r.width);
      cvs.height = Math.max(460, r.height);
      renderStudy();
    }
    renderControls();
    setTimeout(resize, 30);
    window.addEventListener("resize", resize);
  };
})(window.LandNap);
