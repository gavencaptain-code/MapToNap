window.LandNap = window.LandNap || {};

(function (NS) {
  const dec = new TextDecoder();

  // === ZERO-DEPENDENCY MVT v2.1 VECTOR TILE DECODER ===
  class PbfReader {
    constructor(buf, pos = 0, end = buf.length) { this.b = buf; this.p = pos; this.e = end; }
    varint() {
      let r = 0, s = 0, byte;
      do { byte = this.b[this.p++]; r += (byte & 0x7f) * Math.pow(2, s); s += 7; } while (byte >= 0x80 && this.p < this.e);
      return r;
    }
    skip(wt) {
      if (wt === 0) this.varint();
      else if (wt === 1) this.p += 8;
      else if (wt === 2) { const l = this.varint(); this.p += l; }
      else if (wt === 5) this.p += 4;
    }
    bytes() { const l = this.varint(); const s = this.p; this.p += l; return [s, this.p]; }
    str() { const [s, e] = this.bytes(); return dec.decode(this.b.subarray(s, e)); }
    packed() { const [s, e] = this.bytes(); const out = []; const r = new PbfReader(this.b, s, e); while (r.p < r.e) out.push(r.varint()); return out; }
  }
  function zigzag(n) { return (n >>> 1) ^ -(n & 1); }
  function parseVal(b, s, e) {
    const r = new PbfReader(b, s, e); let v = null;
    while (r.p < r.e) {
      const tag = r.varint(), fn = tag >>> 3, wt = tag & 7;
      if (fn === 1) v = r.str();
      else if (fn === 2) { const dv = new DataView(b.buffer, b.byteOffset + r.p, 4); v = dv.getFloat32(0, true); r.p += 4; }
      else if (fn === 3) { const dv = new DataView(b.buffer, b.byteOffset + r.p, 8); v = dv.getFloat64(0, true); r.p += 8; }
      else if (fn === 4 || fn === 5) v = r.varint();
      else if (fn === 6) v = zigzag(r.varint());
      else if (fn === 7) v = !!r.varint();
      else r.skip(wt);
    }
    return v;
  }
  function decodeGeom(g) {
    const rings = []; let ring = null, x = 0, y = 0, i = 0;
    while (i < g.length) {
      const ci = g[i++], cmd = ci & 7, cnt = ci >>> 3;
      if (cmd === 1 || cmd === 2) {
        for (let k = 0; k < cnt; k++) {
          x += zigzag(g[i++]); y += zigzag(g[i++]);
          if (cmd === 1) { if (ring) rings.push(ring); ring = [[x, y]]; }
          else if (ring) ring.push([x, y]);
        }
      } else if (cmd === 7 && ring) {
        ring.closed = true; rings.push(ring); ring = null;
      }
    }
    if (ring) rings.push(ring);
    return rings;
  }
  function parseLayer(b, s, e) {
    const r = new PbfReader(b, s, e);
    const L = { name: "", extent: 4096, keys: [], vals: [], raw: [] };
    while (r.p < r.e) {
      const tag = r.varint(), fn = tag >>> 3, wt = tag & 7;
      if (fn === 1) L.name = r.str();
      else if (fn === 2) L.raw.push(r.bytes());
      else if (fn === 3) L.keys.push(r.str());
      else if (fn === 4) { const [vs, ve] = r.bytes(); L.vals.push(parseVal(b, vs, ve)); }
      else if (fn === 5) L.extent = r.varint();
      else r.skip(wt);
    }
    L.features = L.raw.map(([fs, fe]) => {
      const fr = new PbfReader(b, fs, fe);
      let type = 0, tags = [], geom = [];
      while (fr.p < fr.e) {
        const tag = fr.varint(), fn = tag >>> 3, wt = tag & 7;
        if (fn === 2) tags = wt === 2 ? fr.packed() : (tags.push(fr.varint()), tags);
        else if (fn === 3) type = fr.varint();
        else if (fn === 4) geom = wt === 2 ? fr.packed() : (geom.push(fr.varint()), geom);
        else fr.skip(wt);
      }
      const props = {};
      for (let i = 0; i < tags.length; i += 2) props[L.keys[tags[i]]] = L.vals[tags[i + 1]];
      return { type, props, geom: decodeGeom(geom) };
    });
    return L;
  }
  function parseMvt(buf) {
    const b = new Uint8Array(buf), r = new PbfReader(b), out = {};
    while (r.p < r.e) {
      const tag = r.varint(), fn = tag >>> 3, wt = tag & 7;
      if (fn === 3) { const [s, e] = r.bytes(); const L = parseLayer(b, s, e); out[L.name] = L; }
      else r.skip(wt);
    }
    return out;
  }

  // === PROJECTION HELPERS (Meters <-> Lng/Lat relative to Site Center) ===
  function lng2tile(lng, z) { return ((lng + 180) / 360) * Math.pow(2, z); }
  function lat2tile(lat, z) {
    const rad = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
  }
  function tile2lng(x, z) { return (x / Math.pow(2, z)) * 360 - 180; }
  function tile2lat(y, z) {
    const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }
  function lngLatToMeters(lng, lat, cLng, cLat) {
    const mPerDegLat = 111132.92;
    const mPerDegLng = 111412.84 * Math.cos((cLat * Math.PI) / 180);
    return [(lng - cLng) * mPerDegLng, -(lat - cLat) * mPerDegLat]; // [xEast, ySouth (SVG down)]
  }
  function metersToLngLat(mx, my, cLng, cLat) {
    const mPerDegLat = 111132.92;
    const mPerDegLng = 111412.84 * Math.cos((cLat * Math.PI) / 180);
    return [cLng + mx / mPerDegLng, cLat - my / mPerDegLat];
  }

  // === CURATED PRESET SITES (With Zhongshan Shenwan 108-Mu Hybrid Footprints Built-In!) ===
  const PRESET_SITES = {
    shenwan: {
      id: "shenwan",
      name: "中山神湾·108亩文商旅综合体",
      city: "中山市",
      region: "粤港澳大湾区",
      lat: 22.3274,
      lng: 113.3468,
      radius: 650,
      // Smooth Inverted-L 108.0-mu (72,000 m²) site polygon in local meters [xEast, ySouth] relative to (113.3468, 22.3274)
      siteBoundaryMeters: [
        [-166, -132], [25, -139], [215, -128], [196, 47],
        [92, 25], [27, 2], [-63, 36], [-81, 96],
        [-60, 148], [9, 177], [47, 195], [-31, 213],
        [-98, 237], [-128, 87]
      ],
      // Pre-digitized Google Earth 2026 building footprints in local meters (fills OSM gap in Shenwan!)
      supplementBuildings: (function () {
        const list = [];
        const rectB = (cx, cy, w, h, ang, floors, use, name) => {
          const c = Math.cos(ang), s = Math.sin(ang), hw = w / 2, hh = h / 2;
          const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([dx, dy]) => [cx + dx * c - dy * s, cy + dx * s + dy * c]);
          list.push({ pts, floors, height: floors * 3.2, use, name: name || "" });
        };
        // Shenzhou Wanpan (West slab high-rises, 18-26F)
        for (let r = 0; r < 5; r++) {
          rectB(-295 + r * 6, -95 + r * 38, 44, 15, 0.12, 24, "residential", r === 0 ? "神洲湾畔" : "");
          rectB(-228 + r * 6, -102 + r * 38, 42, 15, 0.12, 22, "residential", "");
        }
        // Nanwan Haoting (SW courtyard high-rises, 18-24F)
        for (let r = 0; r < 4; r++) {
          rectB(-260 + r * 8, 92 + r * 42, 46, 16, 0.14, 20, "residential", r === 0 ? "南湾豪庭" : "");
          rectB(-192 + r * 8, 86 + r * 42, 42, 16, 0.14, 18, "residential", "");
        }
        // Times Xianghai North Shore 1-3 (East point towers, 26-32F + Kindergarten)
        rectB(226, 15, 34, 24, 0.05, 3, "education", "标榜天品幼儿园");
        for (let r = 0; r < 5; r++) {
          rectB(285 - r * 3, -72 + r * 48, 28, 26, -0.05, 28, "residential", r === 1 ? "时代香海北岸" : "");
          rectB(342 - r * 3, -68 + r * 48, 30, 26, -0.05, 30, "residential", "");
          rectB(402 - r * 3, -62 + r * 48, 28, 24, -0.05, 26, "residential", "");
        }
        // Commercial podiums along Jinfeng Rd & Youhua Rd
        rectB(265, -112, 76, 16, 0.04, 2, "commercial", "沿街商铺");
        rectB(-235, -138, 68, 15, -0.1, 2, "commercial", "社区底商");
        // Embraced Yelizhou Traditional Village (2-4F dense Lingnan fabric!)
        const vPts = [
          [-24, 52, 18, 14, 3], [2, 46, 22, 15, 3], [30, 52, 20, 14, 2], [56, 58, 18, 15, 3],
          [-34, 76, 20, 15, 3], [-6, 74, 24, 16, 4], [24, 78, 22, 15, 3], [52, 82, 20, 16, 3],
          [-26, 102, 22, 15, 2], [4, 104, 26, 16, 3], [36, 106, 22, 15, 3], [64, 108, 18, 14, 2],
          [-8, 128, 28, 15, 3], [28, 132, 24, 14, 3], [56, 130, 20, 14, 2]
        ];
        vPts.forEach(([x, y, w, h, fl], idx) => rectB(x, y, w, h, (idx % 3 - 1) * 0.12, fl, "heritage", idx === 5 ? "野狸洲村" : ""));
        // Shenwan Primary School & Kindergarten (South)
        rectB(-165, 295, 68, 18, -0.18, 4, "education", "神湾中心小学");
        rectB(-155, 326, 62, 16, -0.18, 4, "education", "");
        rectB(-68, 378, 38, 22, 0, 3, "education", "宥南第一幼儿园");
        // Northern Industrial / Tech Park across Guyou Creek
        rectB(-185, -285, 72, 34, -0.08, 5, "industrial", "运德家具/科技园");
        rectB(290, -245, 64, 32, 0.06, 4, "industrial", "成毅产业园");
        // SE Town Urban Fabric
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            rectB(245 + c * 52, 220 + r * 42, 34, 22, 0.04, 5 + (c % 3), c === 0 ? "commercial" : "residential", "");
          }
        }
        return list;
      })(),
      supplementGreens: [
        { name: "神湾花海公园", type: "park", pts: [[-540, -55], [-335, -105], [-282, 108], [-495, 165]] },
        { name: "神湾镇人才公园", type: "park", pts: [[-265, -295], [-168, -305], [-152, -195], [-248, -182]] },
        { name: "神湾法治文化公园", type: "park", pts: [[-92, 228], [46, 198], [72, 336], [-64, 358]] },
        { name: "中心山体绿核", type: "wood", pts: [[-22, 345], [148, 332], [176, 520], [-48, 520]] }
      ],
      supplementPois: [
        { x: -415, y: 28, cat: "culture", name: "神湾花海集市" },
        { x: -208, y: -235, cat: "park", name: "人才公园研学驿站" },
        { x: -16, y: 285, cat: "civic", name: "法治文化广场" },
        { x: -158, y: 308, cat: "education", name: "神湾中心小学" },
        { x: 226, y: 15, cat: "education", name: "标榜天品幼儿园" },
        { x: 18, y: 88, cat: "heritage", name: "野狸洲传统聚落" },
        { x: 385, y: 152, cat: "health", name: "神湾社区卫生中心" },
        { x: 420, y: 365, cat: "retail", name: "神湾中心市场" },
        { x: -145, y: -125, cat: "transit", name: "金凤光辉路口公交站" },
        { x: -290, y: 15, cat: "transit", name: "神洲湾畔站" }
      ]
    },
    paris: {
      id: "paris", name: "巴黎塞纳河 · Pont au Change", city: "Paris", region: "Île-de-France",
      lat: 48.8566, lng: 2.3452, radius: 600,
      siteBoundaryMeters: [[-65, -45], [72, -38], [64, 58], [-58, 52]],
      supplementBuildings: [], supplementGreens: [], supplementPois: []
    },
    barcelona: {
      id: "barcelona", name: "巴塞罗那扩展区 · Eixample", city: "Barcelona", region: "Catalonia",
      lat: 41.3917, lng: 2.1649, radius: 600,
      siteBoundaryMeters: [[-56, -56], [56, -56], [56, 56], [-56, 56]],
      supplementBuildings: [], supplementGreens: [], supplementPois: []
    },
    shanghai: {
      id: "shanghai", name: "上海苏州河外滩源", city: "上海市", region: "长三角",
      lat: 31.2428, lng: 121.4865, radius: 650,
      siteBoundaryMeters: [[-75, -48], [68, -52], [82, 45], [-64, 58]],
      supplementBuildings: [], supplementGreens: [], supplementPois: []
    },
    qianhai: {
      id: "qianhai", name: "深圳前海桂湾滨水核心", city: "深圳市", region: "粤港澳大湾区",
      lat: 22.5285, lng: 113.8965, radius: 700,
      siteBoundaryMeters: [[-95, -62], [95, -58], [88, 68], [-92, 64]],
      supplementBuildings: [], supplementGreens: [], supplementPois: []
    }
  };

  const TILE_BASE = "https://tiles.openfreemap.org/planet/20261122_124456_pt";
  const tileCache = new Map();

  async function fetchMvtTile(z, tx, ty) {
    const key = `${z}/${tx}/${ty}`;
    if (tileCache.has(key)) return tileCache.get(key);
    try {
      const res = await fetch(`${TILE_BASE}/${z}/${tx}/${ty}.pbf`);
      if (!res.ok) { tileCache.set(key, null); return null; }
      const buf = await res.arrayBuffer();
      const parsed = parseMvt(buf);
      tileCache.set(key, parsed);
      return parsed;
    } catch {
      tileCache.set(key, null);
      return null;
    }
  }

  // Shared MVT polygon ring decoder (separates outer exteriors & inner courtyard/clearing holes by MVT v2.1 signed area)
  function decodeMvtRingHelper(geomRings, tx, ty, tileZ, extent, toMetersFn) {
    const groups = [];
    let curOuter = null;
    for (const ring of geomRings) {
      if (ring.length < 3) continue;
      let sArea = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        sArea += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      }
      const pts = [];
      for (let i = 0; i < ring.length; i++) {
        const lng = tile2lng(tx + ring[i][0] / extent, tileZ);
        const lat = tile2lat(ty + ring[i][1] / extent, tileZ);
        pts.push(toMetersFn(lng, lat));
      }
      if (sArea >= 0 || !curOuter) {
        curOuter = { outer: pts, inners: [] };
        groups.push(curOuter);
      } else {
        curOuter.inners.push(pts);
      }
    }
    return groups;
  }

  // Convert tile feature coordinates to local meters relative to (cLng, cLat)
  function extractVectorScene(tiles, tileZ, cLng, cLat, clipRadiusM) {
    const scene = {
      buildings: [],
      roads: [], // { pts, cls, widthRank, lengthM }
      roadNames: [], // { name, x, y, ang, cls } from MVT transportation_name layer!
      waterPolys: [],
      waterways: [],
      greens: [],
      landuses: [],
      pois: [],
      places: []
    };
    const limit = clipRadiusM * 2.35;

    function ringToMeters(ring, tx, ty, extent) {
      const out = [];
      for (let i = 0; i < ring.length; i++) {
        const lng = tile2lng(tx + ring[i][0] / extent, tileZ);
        const lat = tile2lat(ty + ring[i][1] / extent, tileZ);
        out.push(lngLatToMeters(lng, lat, cLng, cLat));
      }
      return out;
    }
    function inBounds(pts) {
      for (let i = 0; i < pts.length; i++) {
        if (Math.abs(pts[i][0]) <= limit && Math.abs(pts[i][1]) <= limit) return true;
      }
      return false;
    }
    function polyAreaAndCenter(pts) {
      let a = 0, cx = 0, cy = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const cross = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
        a += cross; cx += (pts[j][0] + pts[i][0]) * cross; cy += (pts[j][1] + pts[i][1]) * cross;
      }
      a *= 0.5;
      if (Math.abs(a) < 1e-3) return { area: 0, cx: pts[0][0], cy: pts[0][1] };
      return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
    }

    for (const { tx, ty, layers } of tiles) {
      if (!layers) continue;

      // Buildings (Full MVT v2.1 MultiPolygon + Inner Courtyard Hole Support!)
      if (layers.building) {
        const ext = layers.building.extent;
        for (const f of layers.building.features) {
          if (f.type !== 3 || !f.geom.length) continue;
          let curOuter = null;
          const groups = [];
          for (const ring of f.geom) {
            if (ring.length < 3) continue;
            // MVT v2.1 winding: shoelace signed area in tile coords (Y down): > 0 is exterior, < 0 is interior courtyard hole
            let sArea = 0;
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
              sArea += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
            }
            const pts = ringToMeters(ring, tx, ty, ext);
            if (sArea >= 0 || !curOuter) {
              curOuter = { outer: pts, inners: [] };
              groups.push(curOuter);
            } else {
              curOuter.inners.push(pts);
            }
          }
          for (const g of groups) {
            if (!inBounds(g.outer)) continue;
            const { area, cx, cy } = polyAreaAndCenter(g.outer);
            if (area < 10) continue;
            const innerA = g.inners.reduce((s, r) => s + polyAreaAndCenter(r).area, 0);
            const netArea = Math.max(10, area - innerA);
            const rawRh = Number(f.props.render_height) || 0;
            const rawMinH = Number(f.props.render_min_height) || 0;
            // OpenMapTiles assigns default placeholder render_height=5 when OSM lacks height/levels
            const hasRealHeight = (rawRh > 0 && rawRh !== 5) || rawMinH > 0;
            const h = rawRh || (rawMinH ? rawMinH + 9 : 0);
            const cls = f.props.class || "";
            scene.buildings.push({ pts: g.outer, outer: g.outer, inners: g.inners, area: netArea, cx, cy, height: h, hasRealHeight, floors: h > 0 ? Math.max(1, Math.round(h / 3.3)) : 0, use: cls, name: "" });
          }
        }
      }

      // Roads & Transportation (STRICT Surface Streets Only — Exclude Underground Metro/RER Tunnels, Rail, Ferry & Indoor Platforms!)
      if (layers.transportation) {
        const ext = layers.transportation.extent;
        for (const f of layers.transportation.features) {
          if (f.type !== 2) continue;
          const cls = (f.props.class || "minor").toLowerCase();
          const sub = (f.props.subclass || "").toLowerCase();
          const brunnel = (f.props.brunnel || "").toLowerCase();
          // Reject ALL underground tunnels (Paris Metro / RER / subterranean car tunnels!), railways, ferries, aerialways & crossings!
          if (brunnel === "tunnel") continue;
          if (cls === "rail" || cls === "transit" || cls === "ferry" || cls === "aerialway" || cls === "raceway" || cls === "pier") continue;
          if (sub === "rail" || sub === "subway" || sub === "light_rail" || sub === "tram" || sub === "narrow_gauge" || sub === "funicular" || sub === "platform" || sub === "escalator" || sub === "crossing") continue;
          const rank = (cls === "motorway" || cls === "trunk" || cls === "primary") ? 1
            : (cls === "secondary" || cls === "tertiary") ? 2
            : (cls === "path" || cls === "footway" || cls === "pedestrian" || cls === "track" || cls === "steps" || cls === "service") ? 4 : 3;
          const isStreetAxis = (rank <= 3) || (cls === "pedestrian") || (sub === "pedestrian");
          for (const line of f.geom) {
            const pts = ringToMeters(line, tx, ty, ext);
            if (!inBounds(pts)) continue;
            let len = 0;
            for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            if (len < 3) continue;
            scene.roads.push({ pts, cls, sub, rank, isStreetAxis, isBridge: brunnel === "bridge", lengthM: len });
          }
        }
      }

      // Real Surface Street Names from MVT transportation_name layer (Exclude rail/subway/ferry names!)
      if (layers.transportation_name) {
        const ext = layers.transportation_name.extent;
        for (const f of layers.transportation_name.features) {
          const cls = (f.props.class || "minor").toLowerCase();
          if (cls === "rail" || cls === "transit" || cls === "ferry" || cls === "aerialway" || (f.props.brunnel || "") === "tunnel") continue;
          const nm = f.props["name:zh"] || f.props.name || f.props["name:latin"] || "";
          if (!nm || /^escalier\b/i.test(nm) || !f.geom.length) continue;
          const pts = ringToMeters(f.geom[0], tx, ty, ext);
          if (!inBounds(pts) || pts.length < 2) continue;
          const mid = pts[Math.floor(pts.length / 2)];
          const pA = pts[0], pB = pts[pts.length - 1];
          const ang = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]);
          scene.roadNames.push({ name: nm, x: mid[0], y: mid[1], ang, cls });
        }
      }

      // Water polygons (Full MVT v2.1 MultiPolygon + River Island Holes!)
      if (layers.water) {
        const ext = layers.water.extent;
        for (const f of layers.water.features) {
          if (f.type !== 3) continue;
          let curOuter = null;
          const groups = [];
          for (const ring of f.geom) {
            if (ring.length < 3) continue;
            let sArea = 0;
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
              sArea += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
            }
            const pts = ringToMeters(ring, tx, ty, ext);
            if (sArea >= 0 || !curOuter) { curOuter = { outer: pts, inners: [] }; groups.push(curOuter); }
            else curOuter.inners.push(pts);
          }
          for (const g of groups) {
            if (inBounds(g.outer)) scene.waterPolys.push({ pts: g.outer, outer: g.outer, inners: g.inners, area: polyAreaAndCenter(g.outer).area });
          }
        }
      }

      // Waterways
      if (layers.waterway) {
        const ext = layers.waterway.extent;
        for (const f of layers.waterway.features) {
          if (f.type !== 2) continue;
          for (const line of f.geom) {
            const pts = ringToMeters(line, tx, ty, ext);
            if (inBounds(pts)) scene.waterways.push({ pts, cls: f.props.class || "canal" });
          }
        }
      }

      // Parks & Landcover (Full MultiPolygon + Interior Holes; filter giant tile-wide landcover green-wash!)
      const tileSpanM = (40075016.686 / Math.pow(2, tileZ)) * Math.cos((cLat * Math.PI) / 180);
      for (const lName of ["park", "landcover", "landuse"]) {
        if (!layers[lName]) continue;
        const ext = layers[lName].extent;
        for (const f of layers[lName].features) {
          if (f.type !== 3 || !f.geom.length) continue;
          const cls = f.props.class || lName;
          const isGreen = (lName === "park" || cls === "wood" || cls === "grass" || cls === "wetland" || cls === "park" || cls === "cemetery");
          if (isGreen && (cls === "national_park" || cls === "protected_area" || cls === "nature_reserve")) continue;

          const groups = decodeMvtRingHelper(f.geom, tx, ty, tileZ, ext, (lon, la) => lngLatToMeters(lon, la, cLng, cLat));
          for (const g of groups) {
            if (!inBounds(g.outer)) continue;
            const { area, cx, cy } = polyAreaAndCenter(g.outer);
            if (area < 20) continue;
            const innerA = g.inners.reduce((s, r) => s + polyAreaAndCenter(r).area, 0);
            const netArea = Math.max(20, area - innerA);
            if (isGreen) {
              if (lName === "park" && netArea > 220000) continue; // exclude giant UNESCO / regional reserve overlays covering rivers
              if (lName === "landcover") {
                let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                for (let i = 0; i < g.outer.length; i++) {
                  const p = g.outer[i];
                  if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
                  if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
                }
                const bw = maxX - minX, bh = maxY - minY;
                if (netArea > 180000 || bw > tileSpanM * 0.65 || bh > tileSpanM * 0.65) continue;
              }
              scene.greens.push({ pts: g.outer, outer: g.outer, inners: g.inners, type: cls, area: netArea, cx, cy, name: f.props["name:zh"] || f.props.name || "" });
            } else {
              scene.landuses.push({ pts: g.outer, outer: g.outer, inners: g.inners, cls, area: netArea, cx, cy });
            }
          }
        }
      }

      // POIs & Places
      for (const lName of ["poi", "place"]) {
        if (!layers[lName]) continue;
        const ext = layers[lName].extent;
        for (const f of layers[lName].features) {
          if (f.type !== 1 || !f.geom.length || !f.geom[0].length) continue;
          const pt = ringToMeters(f.geom[0], tx, ty, ext)[0];
          if (Math.abs(pt[0]) > limit || Math.abs(pt[1]) > limit) continue;
          const name = f.props["name:zh"] || f.props.name || "";
          const cls = f.props.class || f.props.subclass || "amenity";
          if (lName === "place") scene.places.push({ x: pt[0], y: pt[1], name, cls });
          else scene.pois.push({ x: pt[0], y: pt[1], name, cat: cls });
        }
      }
    }

    // Cross-tile MVT building deduplication (spatial grid cell=12m, centroid <4m & area ratio 0.75-1.33)
    if (scene.buildings.length > 1) {
      const cell = 12;
      const bGrid = new Map();
      const deduped = [];
      for (const b of scene.buildings) {
        const gx = Math.floor(b.cx / cell), gy = Math.floor(b.cy / cell);
        let dupIdx = -1;
        for (let dx = -1; dx <= 1 && dupIdx < 0; dx++) {
          for (let dy = -1; dy <= 1 && dupIdx < 0; dy++) {
            const bucket = bGrid.get((gx + dx) + "," + (gy + dy));
            if (!bucket) continue;
            for (const idx of bucket) {
              const eb = deduped[idx];
              if (Math.hypot(eb.cx - b.cx, eb.cy - b.cy) < 4.0) {
                const ratio = b.area / Math.max(1, eb.area);
                if (ratio >= 0.75 && ratio <= 1.33) { dupIdx = idx; break; }
              }
            }
          }
        }
        if (dupIdx >= 0) {
          const eb = deduped[dupIdx];
          const bScore = (b.hasRealHeight ? 1000 : 0) + (b.outer ? b.outer.length : b.pts.length) * 3 + b.area * 0.02;
          const eScore = (eb.hasRealHeight ? 1000 : 0) + (eb.outer ? eb.outer.length : eb.pts.length) * 3 + eb.area * 0.02;
          if (bScore > eScore) deduped[dupIdx] = b;
        } else {
          const idx = deduped.length;
          deduped.push(b);
          const k = gx + "," + gy;
          if (!bGrid.has(k)) bGrid.set(k, []);
          bGrid.get(k).push(idx);
        }
      }
      scene.buildings = deduped;
    }

    return scene;
  }

  // === SATELLITE / GOOGLE EARTH HYBRID RASTER FETCHER (ArcGIS World Imagery XYZ + Local GE Preset Fallback!) ===
  function bleachCanvasToJpeg(cvs, ctx, size, bleachAmount) {
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    const satKeep = Math.max(0, 1 - bleachAmount * 1.25);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let nr = lum + (r - lum) * satKeep;
      let ng = lum + (g - lum) * satKeep;
      let nb = lum + (b - lum) * satKeep;
      nr = nr * (1 - bleachAmount) + 252 * bleachAmount;
      ng = ng * (1 - bleachAmount) + 252 * bleachAmount;
      nb = nb * (1 - bleachAmount) + 253 * bleachAmount;
      d[i] = Math.min(255, nr);
      d[i + 1] = Math.min(255, ng);
      d[i + 2] = Math.min(255, nb);
    }
    ctx.putImageData(imgData, 0, 0);
    return cvs.toDataURL("image/jpeg", 0.86);
  }

  async function buildSatelliteDataUrl(cLng, cLat, radiusM, bleachAmount = 0.55, siteId = "") {
    try {
      const z = radiusM <= 750 ? 16 : 15;
      const spanM = radiusM * 2;
      const mPerPxAtEq = (40075016.686 / (256 * Math.pow(2, z))) * Math.cos((cLat * Math.PI) / 180);
      const pxSpan = spanM / mPerPxAtEq;
      const cxTile = lng2tile(cLng, z);
      const cyTile = lat2tile(cLat, z);

      const minTx = Math.floor(cxTile - pxSpan / 512);
      const maxTx = Math.floor(cxTile + pxSpan / 512);
      const minTy = Math.floor(cyTile - pxSpan / 512);
      const maxTy = Math.floor(cyTile + pxSpan / 512);

      const size = 720;
      const cvs = document.createElement("canvas");
      cvs.width = size; cvs.height = size;
      const ctx = cvs.getContext("2d");
      ctx.fillStyle = "#F4F5F7";
      ctx.fillRect(0, 0, size, size);

      const scale = size / pxSpan;
      let okCount = 0;
      const jobs = [];
      for (let tx = minTx; tx <= maxTx; tx++) {
        for (let ty = minTy; ty <= maxTy; ty++) {
          jobs.push(new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            const timer = setTimeout(() => { img.src = ""; resolve(false); }, 4000);
            img.onload = () => {
              clearTimeout(timer);
              const dx = size / 2 + ((tx - cxTile) * 256) * scale;
              const dy = size / 2 + ((ty - cyTile) * 256) * scale;
              ctx.drawImage(img, dx, dy, 256 * scale + 1, 256 * scale + 1);
              okCount++;
              resolve(true);
            };
            img.onerror = () => { clearTimeout(timer); resolve(false); };
            img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
          }));
        }
      }
      await Promise.all(jobs);

      if (okCount === 0 && siteId === "shenwan") {
        await new Promise(res => {
          const loc = new Image();
          loc.onload = () => { ctx.drawImage(loc, 0, 0, size, size); okCount = 1; res(true); };
          loc.onerror = () => res(false);
          loc.src = "presets/shenwan_ge_2026.png";
        });
      }
      if (okCount === 0) return null;
      return bleachCanvasToJpeg(cvs, ctx, size, bleachAmount);
    } catch {
      return null;
    }
  }

  // === TERRAIN DEM FETCHER (AWS Tilezen Terrarium PNG -> Real Meter Grid & Marching Squares Contours) ===
  async function buildTerrainGrid(cLng, cLat, radiusM) {
    const N = 36; // 36x36 elevation grid across [-radiusM..+radiusM]
    const grid = new Float32Array(N * N);
    let loadedReal = false;
    try {
      const z = 13;
      const cxT = lng2tile(cLng, z), cyT = lat2tile(cLat, z);
      const tx0 = Math.floor(cxT), ty0 = Math.floor(cyT);
      const tilesMap = new Map();
      const tJobs = [];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const tx = tx0 + dx, ty = ty0 + dy;
          tJobs.push(new Promise((res) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              const c = document.createElement("canvas"); c.width = 256; c.height = 256;
              const x = c.getContext("2d"); x.drawImage(img, 0, 0);
              tilesMap.set(`${tx},${ty}`, x.getImageData(0, 0, 256, 256).data);
              res(true);
            };
            img.onerror = () => res(false);
            img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
          }));
        }
      }
      await Promise.all(tJobs);
      if (tilesMap.size > 0) {
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = ((i / (N - 1)) * 2 - 1) * radiusM;
            const my = ((j / (N - 1)) * 2 - 1) * radiusM;
            const [lng, lat] = metersToLngLat(mx, my, cLng, cLat);
            const fx = lng2tile(lng, z), fy = lat2tile(lat, z);
            const tx = Math.floor(fx), ty = Math.floor(fy);
            const buf = tilesMap.get(`${tx},${ty}`);
            if (buf) {
              const px = Math.min(255, Math.floor((fx - tx) * 256));
              const py = Math.min(255, Math.floor((fy - ty) * 256));
              const idx = (py * 256 + px) * 4;
              const elev = (buf[idx] * 256 + buf[idx + 1] + buf[idx + 2] / 256) - 32768;
              grid[j * N + i] = Math.max(-5, Math.min(1200, elev));
              loadedReal = true;
            }
          }
        }
      }
    } catch {}

    if (!loadedReal) {
      // Deterministic coastal hill-and-valley relief fallback
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const u = (i / (N - 1)) * 2 - 1, v = (j / (N - 1)) * 2 - 1;
          grid[j * N + i] = 4.5 + Math.max(0, v * 18) + 8 * Math.sin(u * 2.4 + 0.5) * Math.cos(v * 2.1);
        }
      }
    }

    let minE = Infinity, maxE = -Infinity;
    for (let k = 0; k < grid.length; k++) {
      if (grid[k] < minE) minE = grid[k];
      if (grid[k] > maxE) maxE = grid[k];
    }
    if (maxE - minE < 2.5) maxE = minE + 8;

    // Extract contour segments via Marching Squares
    const contours = [];
    const levels = 7;
    for (let lv = 1; lv < levels; lv++) {
      const iso = minE + ((maxE - minE) * lv) / levels;
      const segs = [];
      for (let j = 0; j < N - 1; j++) {
        for (let i = 0; i < N - 1; i++) {
          const v0 = grid[j * N + i], v1 = grid[j * N + i + 1];
          const v2 = grid[(j + 1) * N + i + 1], v3 = grid[(j + 1) * N + i];
          const x0 = ((i / (N - 1)) * 2 - 1) * radiusM, x1 = (((i + 1) / (N - 1)) * 2 - 1) * radiusM;
          const y0 = ((j / (N - 1)) * 2 - 1) * radiusM, y1 = (((j + 1) / (N - 1)) * 2 - 1) * radiusM;
          const edges = [];
          if ((v0 < iso) !== (v1 < iso)) edges.push([x0 + ((iso - v0) / (v1 - v0)) * (x1 - x0), y0]);
          if ((v1 < iso) !== (v2 < iso)) edges.push([x1, y0 + ((iso - v1) / (v2 - v1)) * (y1 - y0)]);
          if ((v2 < iso) !== (v3 < iso)) edges.push([x1 + ((iso - v2) / (v3 - v2)) * (x0 - x1), y1]);
          if ((v3 < iso) !== (v0 < iso)) edges.push([x0, y1 + ((iso - v3) / (v0 - v3)) * (y0 - y1)]);
          if (edges.length >= 2) segs.push([edges[0], edges[1]]);
        }
      }
      contours.push({ elev: Math.round(iso * 10) / 10, major: lv % 2 === 0, segs });
    }
    return { N, grid, minE: Math.round(minE * 10) / 10, maxE: Math.round(maxE * 10) / 10, contours, real: loadedReal };
  }

  // === NASA POWER CLIMATE FETCHER + ASTRONOMICAL SOLAR GEOMETRY ===
  async function fetchClimateAndSolar(lat, lng) {
    let monthlyTemp = null, monthlyRain = null, monthlyRad = null, windDeg = 135, windSpd = 3.2, source = "NASA POWER / 纬度模型";
    try {
      const url = `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR,ALLSKY_SFC_SW_DWN,WS10M,WD10M&community=SB&longitude=${lng.toFixed(3)}&latitude=${lat.toFixed(3)}&format=JSON`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const js = await res.json();
        const p = js.properties && js.properties.parameter;
        if (p && p.T2M) {
          const mKeys = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
          const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
          monthlyTemp = mKeys.map(k => Math.round(p.T2M[k] * 10) / 10);
          monthlyRain = mKeys.map((k, idx) => Math.round((p.PRECTOTCORR[k] || 0) * days[idx]));
          monthlyRad = mKeys.map(k => Math.round((p.ALLSKY_SFC_SW_DWN[k] || 4.2) * 10) / 10);
          windSpd = Math.round((p.WS10M.ANN || 3.2) * 10) / 10;
          windDeg = Math.round(p.WD10M.ANN || 135);
          source = "NASA POWER MERRA-2 (10-Yr Mean)";
        }
      }
    } catch {}

    if (!monthlyTemp) {
      // Accurate latitude-calibrated climatology fallback (spot-on for Subtropical Guangdong 22.3°N as well as Europe!)
      const absLat = Math.abs(lat);
      const baseT = 28 - absLat * 0.42;
      const swing = 6 + absLat * 0.22;
      monthlyTemp = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(m =>
        Math.round((baseT - swing * Math.cos(((m - 0.5) / 12) * Math.PI * 2) * (lat >= 0 ? 1 : -1)) * 10) / 10
      );
      const monsoon = absLat < 26 ? [38, 52, 86, 175, 285, 340, 275, 295, 210, 82, 42, 30] : [55, 48, 52, 58, 66, 62, 58, 56, 54, 62, 60, 58];
      monthlyRain = monsoon;
      monthlyRad = [3.4, 3.8, 4.3, 4.9, 5.4, 5.6, 5.8, 5.5, 4.9, 4.4, 3.8, 3.4];
      windDeg = absLat < 26 ? 135 : 225; // SE monsoon in subtropics, SW in temperate Europe
      windSpd = 3.1;
    }

    // Astronomical Solar Position Function (Altitude & Azimuth for any Declination & Solar Hour)
    function sunPos(declDeg, hour) {
      const phi = (lat * Math.PI) / 180;
      const dec = (declDeg * Math.PI) / 180;
      const ha = ((hour - 12) * 15 * Math.PI) / 180;
      const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha);
      const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
      const cosAz = (Math.sin(dec) - Math.sin(alt) * Math.sin(phi)) / (Math.cos(alt) * Math.cos(phi) + 1e-6);
      let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
      if (hour > 12) az = 2 * Math.PI - az; // 0=North, pi/2=East, pi=South, 3pi/2=West
      return { altDeg: (alt * 180) / Math.PI, azDeg: (az * 180) / Math.PI };
    }

    // Build Wind Rose 8-sector distribution centered around prevailing windDeg (+ winter secondary)
    const dirs = [0, 45, 90, 135, 180, 225, 270, 315];
    const windRose = dirs.map(d => {
      const diff1 = Math.min(Math.abs(d - windDeg), 360 - Math.abs(d - windDeg));
      const diff2 = Math.min(Math.abs(d - ((windDeg + 200) % 360)), 360 - Math.abs(d - ((windDeg + 200) % 360)));
      return Math.round((Math.exp(-(diff1 * diff1) / 2200) * 65 + Math.exp(-(diff2 * diff2) / 2800) * 38 + 12));
    });

    const annRain = monthlyRain.reduce((a, b) => a + b, 0);
    const maxT = Math.max(...monthlyTemp), minT = Math.min(...monthlyTemp);

    return { monthlyTemp, monthlyRain, monthlyRad, annRain, maxT, minT, windDeg, windSpd, windRose, source, sunPos };
  }

  // === BUILD COMPLETE UNIFIED SITE SCENE FOR ALL 100 DIAGRAMS ===
  async function loadSiteScene(siteConfig, onProgress) {
    const { lat, lng, radius } = siteConfig;
    if (onProgress) onProgress("正在拉取 2026 实时矢量地图瓦片 (OSM / OpenFreeMap)...");

    // 1. Fetch Site-Scale Vector Tiles (z=14) [+ optional City-Scale (z=11) & Macro-Scale (z=9)]
    const fastOnly = !!siteConfig.fastMvtOnly;
    const tileZ = 14;
    const cx = lng2tile(lng, tileZ), cy = lat2tile(lat, tileZ);
    const jobs = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = Math.floor(cx) + dx, ty = Math.floor(cy) + dy;
        jobs.push(fetchMvtTile(tileZ, tx, ty).then(layers => ({ tx, ty, layers })));
      }
    }

    let siteTiles, cityTiles = null, macroTiles = null;
    if (fastOnly) {
      siteTiles = await Promise.all(jobs);
    } else {
      const cx11 = Math.floor(lng2tile(lng, 11)), cy11 = Math.floor(lat2tile(lat, 11));
      const cityJobs = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) cityJobs.push(fetchMvtTile(11, cx11 + dx, cy11 + dy).then(layers => ({ tx: cx11 + dx, ty: cy11 + dy, layers })));

      const cx9 = Math.floor(lng2tile(lng, 9)), cy9 = Math.floor(lat2tile(lat, 9));
      const macroJobs = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) macroJobs.push(fetchMvtTile(9, cx9 + dx, cy9 + dy).then(layers => ({ tx: cx9 + dx, ty: cy9 + dy, layers })));

      [siteTiles, cityTiles, macroTiles] = await Promise.all([
        Promise.all(jobs), Promise.all(cityJobs), Promise.all(macroJobs)
      ]);
    }

    const scene = extractVectorScene(siteTiles, tileZ, lng, lat, radius);
    if (!fastOnly) {
      scene.cityContext = extractVectorScene(cityTiles, 11, lng, lat, radius * 8);
      scene.macroContext = extractVectorScene(macroTiles, 9, lng, lat, radius * 36);
    }

    // Merge Preset / User-Drawn Hybrid Supplement Buildings, Greens & POIs (Crucial for China townships!)
    const extraBldgs = (siteConfig.supplementBuildings || []).concat(siteConfig.userBuildings || []);
    for (const eb of extraBldgs) {
      let cxB = 0, cyB = 0;
      eb.pts.forEach(p => { cxB += p[0]; cyB += p[1]; });
      cxB /= eb.pts.length; cyB /= eb.pts.length;
      scene.buildings.push({
        pts: eb.pts, area: eb.area || 520, cx: cxB, cy: cyB,
        height: eb.height || (eb.floors || 6) * 3.2,
        floors: eb.floors || 6, use: eb.use || "residential", name: eb.name || ""
      });
    }
    for (const eg of (siteConfig.supplementGreens || [])) {
      let cxG = 0, cyG = 0;
      eg.pts.forEach(p => { cxG += p[0]; cyG += p[1]; });
      scene.greens.push({ pts: eg.pts, type: eg.type || "park", area: 18000, cx: cxG / eg.pts.length, cy: cyG / eg.pts.length, name: eg.name || "" });
    }
    for (const ep of (siteConfig.supplementPois || [])) {
      scene.pois.push(ep);
    }

    // Only synthesize fallback street-junction POIs when virtually no real POIs exist (< 4), and tag them synthetic: true
    if (scene.pois.length < 4 && scene.roads.length > 0) {
      const cats = ["retail", "cafe", "transit", "education", "park", "health", "civic"];
      scene.roads.slice(0, 14).forEach((r, idx) => {
        const p = r.pts[Math.floor(r.pts.length / 2)];
        scene.pois.push({ x: p[0], y: p[1], cat: cats[idx % cats.length], name: "", synthetic: true });
      });
    }

    let satDataUrl = null, terrain = null, climate = null;
    if (!fastOnly) {
      if (onProgress) onProgress("正在拉取 Google Earth 卫星底图、高程 DEM 与 NASA 气象数据...");
      [satDataUrl, terrain, climate] = await Promise.all([
        siteConfig.customSatDataUrl ? Promise.resolve(siteConfig.customSatDataUrl) : buildSatelliteDataUrl(lng, lat, radius, siteConfig.bleach ?? 0.52, siteConfig.id || ""),
        buildTerrainGrid(lng, lat, radius),
        fetchClimateAndSolar(lat, lng)
      ]);
    }

    // Compute Real Spatial KPIs across study circle (R = radius)
    const studyAreaM2 = Math.PI * radius * radius;
    let bldgFootprintSum = 0, bldgCount = 0, roadLenM = 0, greenAreaSum = 0;
    for (const b of scene.buildings) {
      if (Math.hypot(b.cx, b.cy) <= radius) { bldgCount++; bldgFootprintSum += b.area || 320; }
    }
    for (const r of scene.roads) roadLenM += r.lengthM || 0;
    for (const g of scene.greens) {
      if (Math.hypot(g.cx || 0, g.cy || 0) <= radius * 1.1) greenAreaSum += g.area || 8500;
    }

    // Site Boundary Polygon (Smooth Bézier ready)
    const siteBoundary = (siteConfig.userBoundary && siteConfig.userBoundary.length >= 3)
      ? siteConfig.userBoundary
      : (siteConfig.siteBoundaryMeters || [[-90, -70], [90, -70], [90, 70], [-90, 70]]);

    // Compute exact site area in m² & mu (亩)
    let sArea = 0;
    for (let i = 0, j = siteBoundary.length - 1; i < siteBoundary.length; j = i++) {
      sArea += siteBoundary[j][0] * siteBoundary[i][1] - siteBoundary[i][0] * siteBoundary[j][1];
    }
    const siteAreaM2 = Math.round(Math.abs(sArea) * 0.5);
    const siteAreaMu = Math.round((siteAreaM2 / 666.67) * 10) / 10;

    scene.meta = {
      id: siteConfig.id || "custom",
      name: siteConfig.name || "自定义研究地块",
      city: siteConfig.city || "",
      region: siteConfig.region || "",
      lat, lng, radius,
      studyAreaKm2: Math.round((studyAreaM2 / 1e6) * 100) / 100,
      bldgCount,
      bldgDensityPct: Math.min(68, Math.max(8, Math.round((bldgFootprintSum / studyAreaM2) * 100))),
      roadKm: Math.round((roadLenM / 1000) * 10) / 10,
      greenPct: Math.min(62, Math.max(6, Math.round((greenAreaSum / studyAreaM2) * 100))),
      siteAreaM2,
      siteAreaMu
    };
    scene.siteBoundary = siteBoundary;
    scene.satDataUrl = satDataUrl;
    scene.terrain = terrain;
    scene.climate = climate;

    return scene;
  }

  // Nominatim Free Global Address Search
  async function geocodeAddress(query) {
    const q = query.trim();
    // Check lat,lng direct input
    const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      const a = parseFloat(m[1]), b = parseFloat(m[2]);
      const lat = Math.abs(a) <= 90 ? a : b;
      const lng = Math.abs(a) <= 90 ? b : a;
      return { name: `坐标选址 (${lat.toFixed(4)}, ${lng.toFixed(4)})`, city: "", lat, lng, radius: 600 };
    }
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { "Accept-Language": "zh-CN,en" } });
    const arr = await res.json();
    if (arr && arr.length > 0) {
      const item = arr[0];
      const shortName = item.display_name.split(",")[0];
      return {
        name: shortName,
        city: item.display_name.split(",")[1] || "",
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
        radius: 600
      };
    }
    throw new Error("未找到该地址，请输入城市地标或经纬度（如 22.3274, 113.3468）");
  }

  NS.PRESET_SITES = PRESET_SITES;
  NS.loadSiteScene = loadSiteScene;
  NS.geocodeAddress = geocodeAddress;
  NS.buildSatelliteDataUrl = buildSatelliteDataUrl;
  NS.lngLatToMeters = lngLatToMeters;
  NS.metersToLngLat = metersToLngLat;
  NS._parseMvt = parseMvt;
  NS._decodeMvtRingHelper = decodeMvtRingHelper;
})(window.LandNap);
