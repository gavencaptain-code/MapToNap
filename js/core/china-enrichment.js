window.LandNap = window.LandNap || {};

(function (NS) {
  // === CHINA & GLOBAL HIGH-PRECISION GEOSPATIAL ENRICHMENT ENGINE ===
  // 1. Zero-dependency PMTiles v3 Reader for Overture Maps (buildings + transportation)
  // 2. TUM GlobalBuildingAtlas LoD1 GeoParquet Height Enricher (browser HTTP Range + row-group bbox pruning)
  // 3. Optional User-Keyed AMap (高德) & Tianditu (天地图) Geocoding & 8-Need POI Connectors

  const OVERTURE_S3_BASE = "https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com";
  const OVERTURE_FALLBACK_RELEASE = "2026-11-18.0";
  const TUM_GBA_BASE = "https://data.source.coop/tge-labs/globalbuildingatlas-lod1";
  const HYPARQUET_URL = "https://cdn.jsdelivr.net/npm/hyparquet@1.14.0/+esm";
  const HYPARQUET_COMP_URL = "https://cdn.jsdelivr.net/npm/hyparquet-compressors@1.1.1/+esm";

  const LS_AMAP_KEY = "landnap_amap_key";
  const LS_TDT_KEY = "landnap_tdt_key";

  let cachedOvertureRelease = null;
  let overtureReleasePromise = null;
  const pmHeaderCache = new Map(); // url -> Promise<{ hdr, rootDir }>
  const pmTileCache = new Map();   // `${url}|${z}/${x}/${y}` -> Promise<parsedMvt|null>
  const tumMetaCache = new Map();  // tileUrl -> Promise<{ file, metadata, tileName }|null>
  let hyparquetModsPromise = null;

  // === 1. USER API KEY MANAGEMENT (AMap / Tianditu) ===
  function getChinaKeys() {
    try {
      return {
        amapKey: (localStorage.getItem(LS_AMAP_KEY) || "").trim(),
        tdtKey: (localStorage.getItem(LS_TDT_KEY) || "").trim()
      };
    } catch {
      return { amapKey: "", tdtKey: "" };
    }
  }

  function setChinaKeys({ amapKey = "", tdtKey = "" } = {}) {
    try {
      const a = String(amapKey || "").trim();
      const t = String(tdtKey || "").trim();
      if (a) localStorage.setItem(LS_AMAP_KEY, a); else localStorage.removeItem(LS_AMAP_KEY);
      if (t) localStorage.setItem(LS_TDT_KEY, t); else localStorage.removeItem(LS_TDT_KEY);
    } catch {}
    return getChinaKeys();
  }

  // === 2. ZERO-DEPENDENCY PMTILES v3 READER (Overture Maps) ===
  async function getLatestOvertureRelease() {
    if (cachedOvertureRelease) return cachedOvertureRelease;
    if (overtureReleasePromise) return overtureReleasePromise;
    overtureReleasePromise = (async () => {
      try {
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 4500);
        const res = await fetch(`${OVERTURE_S3_BASE}/?list-type=2&prefix=tiles/&delimiter=/`, { signal: ctrl.signal });
        clearTimeout(tm);
        if (res.ok) {
          const xml = await res.text();
          const releases = [];
          const re = /<Prefix>tiles\/([^/<]+)\/<\/Prefix>/g;
          let m;
          while ((m = re.exec(xml)) !== null) {
            if (/^\d{4}-\d{2}-\d{2}/.test(m[1])) releases.push(m[1]);
          }
          if (releases.length) {
            releases.sort();
            cachedOvertureRelease = releases[releases.length - 1];
            return cachedOvertureRelease;
          }
        }
      } catch {}
      cachedOvertureRelease = OVERTURE_FALLBACK_RELEASE;
      return cachedOvertureRelease;
    })();
    return overtureReleasePromise;
  }

  async function fetchRangeBytes(url, offset, length, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { Range: `bytes=${offset}-${offset + length - 1}` },
        signal: ctrl.signal
      });
      clearTimeout(tm);
      if (res.status !== 206 && res.status !== 200) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      if (res.status === 200 && buf.length > length) {
        return buf.subarray(offset, offset + length);
      }
      return buf;
    } catch (err) {
      clearTimeout(tm);
      throw err;
    }
  }

  async function decompressBytes(bytes, compType) {
    if (compType === 1 || compType === 0) return bytes; // None / Unknown
    if (compType === 2) { // Gzip
      if (typeof DecompressionStream !== "undefined") {
        const ds = new DecompressionStream("gzip");
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        return new Uint8Array(await new Response(stream).arrayBuffer());
      }
      throw new Error("DecompressionStream('gzip') unavailable");
    }
    throw new Error(`Unsupported PMTiles compression: ${compType}`);
  }

  function readVarint(buf, state) {
    let val = 0, shift = 0;
    while (state.p < buf.length) {
      const b = buf[state.p++];
      val += (b & 0x7f) * Math.pow(2, shift);
      if (b < 0x80) break;
      shift += 7;
    }
    return val;
  }

  function readVarintBig(buf, state) {
    let val = 0n, shift = 0n;
    while (state.p < buf.length) {
      const b = buf[state.p++];
      val |= BigInt(b & 0x7f) << shift;
      if (b < 0x80) break;
      shift += 7n;
    }
    return val;
  }

  function readU64(dv, off) {
    const lo = dv.getUint32(off, true);
    const hi = dv.getUint32(off + 4, true);
    return hi * 4294967296 + lo;
  }

  function zxyToTileId(z, x, y) {
    let acc = 0n;
    for (let tz = 0; tz < z; tz++) acc += 1n << BigInt(2 * tz);
    const n = 1n << BigInt(z);
    let lx = BigInt(x), ly = BigInt(y), d = 0n;
    for (let s = n >> 1n; s > 0n; s >>= 1n) {
      const rx = (lx & s) > 0n ? 1n : 0n;
      const ry = (ly & s) > 0n ? 1n : 0n;
      d += s * s * ((3n * rx) ^ ry);
      if (ry === 0n) {
        if (rx === 1n) {
          lx = n - 1n - lx;
          ly = n - 1n - ly;
        }
        const tmp = lx; lx = ly; ly = tmp;
      }
    }
    return acc + d;
  }

  function parsePmDirectory(buf) {
    const st = { p: 0 };
    const n = readVarint(buf, st);
    const entries = new Array(n);
    let lastId = 0n;
    for (let i = 0; i < n; i++) {
      lastId += readVarintBig(buf, st);
      entries[i] = { tileId: lastId, runLength: 0, length: 0, offset: 0 };
    }
    for (let i = 0; i < n; i++) entries[i].runLength = readVarint(buf, st);
    for (let i = 0; i < n; i++) entries[i].length = readVarint(buf, st);
    for (let i = 0; i < n; i++) {
      const tmp = readVarint(buf, st);
      if (tmp === 0 && i > 0) entries[i].offset = entries[i - 1].offset + entries[i - 1].length;
      else entries[i].offset = tmp - 1;
    }
    return entries;
  }

  function findDirEntry(dir, tileId) {
    let lo = 0, hi = dir.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const e = dir[mid];
      if (tileId < e.tileId) {
        hi = mid - 1;
      } else if (e.runLength > 0 && tileId >= e.tileId + BigInt(e.runLength)) {
        lo = mid + 1;
      } else if (e.runLength === 0 && mid + 1 < dir.length && tileId >= dir[mid + 1].tileId) {
        lo = mid + 1;
      } else {
        return e;
      }
    }
    return null;
  }

  async function getPmHeaderAndRoot(url) {
    if (pmHeaderCache.has(url)) return pmHeaderCache.get(url);
    const p = (async () => {
      const initBuf = await fetchRangeBytes(url, 0, 16384, 8000);
      if (initBuf.length < 127 || initBuf[0] !== 0x50 || initBuf[1] !== 0x4d || initBuf[7] !== 3) {
        throw new Error("Invalid PMTiles v3 header");
      }
      const dv = new DataView(initBuf.buffer, initBuf.byteOffset, 127);
      const hdr = {
        rootOffset: readU64(dv, 8),
        rootLength: readU64(dv, 16),
        leafOffset: readU64(dv, 40),
        dataOffset: readU64(dv, 56),
        intComp: initBuf[97],
        tileComp: initBuf[98],
        minZoom: initBuf[100],
        maxZoom: initBuf[101]
      };
      let rootRaw;
      if (hdr.rootOffset + hdr.rootLength <= initBuf.length) {
        rootRaw = initBuf.subarray(hdr.rootOffset, hdr.rootOffset + hdr.rootLength);
      } else {
        rootRaw = await fetchRangeBytes(url, hdr.rootOffset, hdr.rootLength, 8000);
      }
      const rootDir = parsePmDirectory(await decompressBytes(rootRaw, hdr.intComp));
      return { hdr, rootDir };
    })().catch(err => {
      pmHeaderCache.delete(url);
      throw err;
    });
    pmHeaderCache.set(url, p);
    return p;
  }

  async function fetchPmMvtTile(url, z, tx, ty) {
    const key = `${url}|${z}/${tx}/${ty}`;
    if (pmTileCache.has(key)) return pmTileCache.get(key);
    const p = (async () => {
      try {
        const { hdr, rootDir } = await getPmHeaderAndRoot(url);
        if (z < hdr.minZoom || z > hdr.maxZoom) return null;
        const tid = zxyToTileId(z, tx, ty);
        let dir = rootDir;
        for (let depth = 0; depth < 4; depth++) {
          const e = findDirEntry(dir, tid);
          if (!e) return null;
          if (e.runLength > 0) {
            const tileRaw = await fetchRangeBytes(url, hdr.dataOffset + e.offset, e.length, 8500);
            const mvtBytes = await decompressBytes(tileRaw, hdr.tileComp);
            return NS._parseMvt ? NS._parseMvt(mvtBytes) : null;
          }
          const leafRaw = await fetchRangeBytes(url, hdr.leafOffset + e.offset, e.length, 8500);
          dir = parsePmDirectory(await decompressBytes(leafRaw, hdr.intComp));
        }
        return null;
      } catch {
        return null;
      }
    })();
    pmTileCache.set(key, p);
    return p;
  }

  // Helpers matching data-engine.js / osm-google-engine.js conventions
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

  function mapOvertureUse(props) {
    const sub = String(props.subtype || "").toLowerCase();
    const cls = String(props.class || "").toLowerCase();
    if (sub === "commercial" || cls === "retail" || cls === "commercial" || cls === "supermarket" || cls === "hotel" || cls === "mall") return "com";
    if (sub === "education" || sub === "medical" || sub === "civic" || sub === "religious" || sub === "transportation" ||
        cls === "school" || cls === "university" || cls === "hospital" || cls === "public" || cls === "civic" || cls === "church" || cls === "government" || cls === "train_station") return "pub";
    if (cls === "office") return "off";
    if (sub === "industrial" || sub === "agricultural" || cls === "industrial" || cls === "warehouse" || cls === "factory") return "ind";
    if (sub === "residential" || cls === "residential" || cls === "apartments" || cls === "house" || cls === "detached" || cls === "dormitory") return "res";
    return "unk";
  }

  function extractOvertureName(props) {
    if (props["@name"]) return String(props["@name"]);
    if (props.name) return String(props.name);
    if (typeof props.names === "string" && props.names.startsWith("{")) {
      try {
        const js = JSON.parse(props.names);
        return (js.common && (js.common["zh-Hans"] || js.common.zh)) || js.primary || "";
      } catch {}
    }
    return "";
  }

  function polyStats(pts) {
    if (!pts || pts.length < 3) return { area: 0, cx: 0, cy: 0 };
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const cr = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
      a += cr; cx += (pts[j][0] + pts[i][0]) * cr; cy += (pts[j][1] + pts[i][1]) * cr;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-3) return { area: 0, cx: pts[0][0], cy: pts[0][1] };
    return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
  }

  function dedupeBuildings(list) {
    const cell = 12;
    const grid = new Map();
    const out = [];
    for (const b of list) {
      const gx = Math.floor(b.cx / cell), gy = Math.floor(b.cy / cell);
      let dupIdx = -1;
      for (let dx = -1; dx <= 1 && dupIdx < 0; dx++) {
        for (let dy = -1; dy <= 1 && dupIdx < 0; dy++) {
          const bucket = grid.get((gx + dx) + "," + (gy + dy));
          if (!bucket) continue;
          for (const idx of bucket) {
            const eb = out[idx];
            if (Math.hypot(eb.cx - b.cx, eb.cy - b.cy) < 4.0) {
              const ratio = b.area / Math.max(1, eb.area);
              if (ratio >= 0.75 && ratio <= 1.33) { dupIdx = idx; break; }
            }
          }
        }
      }
      if (dupIdx >= 0) {
        const eb = out[dupIdx];
        const bScore = (b.hasRealHeight ? 1000 : 0) + b.outer.length * 2 + b.area * 0.01;
        const eScore = (eb.hasRealHeight ? 1000 : 0) + eb.outer.length * 2 + eb.area * 0.01;
        if (bScore > eScore) out[dupIdx] = b;
      } else {
        const idx = out.length;
        out.push(b);
        const k = gx + "," + gy;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(idx);
      }
    }
    return out;
  }

  async function fetchOvertureBuildings(lat, lng, radiusM, proj) {
    const release = await getLatestOvertureRelease();
    const pmUrl = `${OVERTURE_S3_BASE}/tiles/${release}/buildings.pmtiles`;
    const z = 14;
    const cxT = Math.floor(lng2tile(lng, z));
    const cyT = Math.floor(lat2tile(lat, z));
    const limit = radiusM * 2.15;

    const jobs = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = cxT + dx, ty = cyT + dy;
        jobs.push(fetchPmMvtTile(pmUrl, z, tx, ty).then(layers => ({ tx, ty, layers })));
      }
    }
    const tiles = await Promise.all(jobs);
    const rawBuildings = [];
    const ringHelper = NS._decodeMvtRingHelper;

    for (const { tx, ty, layers } of tiles) {
      if (!layers || !layers.building) continue;
      const layer = layers.building;
      const ext = layer.extent || 4096;
      for (const f of layer.features) {
        if (f.type !== 3 || !f.geom.length) continue;
        if (f.props.is_underground === true) continue;
        const groups = ringHelper
          ? ringHelper(f.geom, tx, ty, z, ext, (lon, la) => proj.toLocal(lon, la))
          : (() => {
              const gs = []; let cur = null;
              for (const ring of f.geom) {
                if (ring.length < 3) continue;
                let sA = 0;
                for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sA += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
                const pts = ring.map(pt => proj.toLocal(tile2lng(tx + pt[0] / ext, z), tile2lat(ty + pt[1] / ext, z)));
                if (sA >= 0 || !cur) { cur = { outer: pts, inners: [] }; gs.push(cur); }
                else cur.inners.push(pts);
              }
              return gs;
            })();

        const hVal = Number(f.props.height) || 0;
        const flVal = Number(f.props.num_floors) || 0;
        const hasRealHeight = hVal > 0 || flVal > 0;
        const h = hVal > 0 ? hVal : (flVal > 0 ? flVal * 3.3 : 0);
        const use = mapOvertureUse(f.props);
        const name = extractOvertureName(f.props);

        for (const g of groups) {
          let inside = false;
          for (let i = 0; i < g.outer.length; i++) {
            if (Math.abs(g.outer[i][0]) <= limit && Math.abs(g.outer[i][1]) <= limit) { inside = true; break; }
          }
          if (!inside) continue;
          const st = polyStats(g.outer);
          if (st.area < 10) continue;
          const innerA = g.inners.reduce((s, r) => s + polyStats(r).area, 0);
          const netArea = Math.max(10, st.area - innerA);
          rawBuildings.push({
            outer: g.outer,
            inners: g.inners,
            area: netArea,
            cx: st.cx,
            cy: st.cy,
            height: h,
            hasRealHeight,
            heightSource: hasRealHeight ? "Overture" : "",
            floors: flVal > 0 ? Math.max(1, Math.round(flVal)) : (h > 0 ? Math.max(1, Math.round(h / 3.3)) : 0),
            use,
            name,
            source: "overture"
          });
        }
      }
    }

    return { buildings: dedupeBuildings(rawBuildings), release };
  }

  async function fetchOvertureRoads(lat, lng, radiusM, proj) {
    const release = await getLatestOvertureRelease();
    const pmUrl = `${OVERTURE_S3_BASE}/tiles/${release}/transportation.pmtiles`;
    const z = 14;
    const cxT = Math.floor(lng2tile(lng, z));
    const cyT = Math.floor(lat2tile(lat, z));
    const limit = radiusM * 2.15;

    const jobs = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = cxT + dx, ty = cyT + dy;
        jobs.push(fetchPmMvtTile(pmUrl, z, tx, ty).then(layers => ({ tx, ty, layers })));
      }
    }
    const tiles = await Promise.all(jobs);
    const roads = [];

    for (const { tx, ty, layers } of tiles) {
      if (!layers || !layers.segment) continue;
      const layer = layers.segment;
      const ext = layer.extent || 4096;
      for (const f of layer.features) {
        if (f.type !== 2 || !f.geom.length) continue;
        const sub = String(f.props.subtype || "").toLowerCase();
        const cls = String(f.props.class || "residential").toLowerCase();
        if (sub && sub !== "road") continue; // exclude rail, water
        if (cls === "motorway" || cls === "ferry" || cls === "rail" || cls === "track") continue;
        if (f.props.is_tunnel === true || Number(f.props.level) < 0) continue;
        const rank = (cls === "trunk" || cls === "primary") ? 1
          : (cls === "secondary" || cls === "tertiary") ? 2
          : (cls === "footway" || cls === "pedestrian" || cls === "path" || cls === "cycleway" || cls === "steps" || cls === "service") ? 4 : 3;
        const isStreetAxis = (rank <= 3) || cls === "pedestrian";
        const name = extractOvertureName(f.props);
        for (const line of f.geom) {
          if (line.length < 2) continue;
          const pts = line.map(pt => proj.toLocal(tile2lng(tx + pt[0] / ext, z), tile2lat(ty + pt[1] / ext, z)));
          let inside = false;
          for (let i = 0; i < pts.length; i++) {
            if (Math.abs(pts[i][0]) <= limit && Math.abs(pts[i][1]) <= limit) { inside = true; break; }
          }
          if (!inside) continue;
          let len = 0;
          for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
          if (len < 3) continue;
          roads.push({ pts, rank, hw: cls, sub: "", isStreetAxis, isBridge: !!f.props.is_bridge, name, len });
        }
      }
    }
    return { roads, release };
  }

  async function fetchOvertureWater(lat, lng, radiusM, proj) {
    const release = await getLatestOvertureRelease();
    const pmUrl = `${OVERTURE_S3_BASE}/tiles/${release}/base.pmtiles`;
    const z = 14;
    const cxT = Math.floor(lng2tile(lng, z));
    const cyT = Math.floor(lat2tile(lat, z));
    const limit = radiusM * 2.15;

    const jobs = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = cxT + dx, ty = cyT + dy;
        jobs.push(fetchPmMvtTile(pmUrl, z, tx, ty).then(layers => ({ tx, ty, layers })));
      }
    }
    const tiles = await Promise.all(jobs);
    const waterPolys = [];
    const waterways = [];
    const ringHelper = NS._decodeMvtRingHelper;
    const seenPoly = new Set();
    const seenLine = new Set();

    for (const { tx, ty, layers } of tiles) {
      if (!layers || !layers.water) continue;
      const layer = layers.water;
      const ext = layer.extent || 4096;
      for (const f of layer.features) {
        const sub = String(f.props.subtype || f.props.class || "water").toLowerCase();
        if (f.props.is_intermittent === true || f.props.is_salt === true) continue;
        if (f.type === 3 && f.geom.length) {
          const groups = ringHelper
            ? ringHelper(f.geom, tx, ty, z, ext, (lon, la) => proj.toLocal(lon, la))
            : [{ outer: f.geom[0].map(pt => proj.toLocal(tile2lng(tx + pt[0] / ext, z), tile2lat(ty + pt[1] / ext, z))), inners: [] }];
          for (const g of groups) {
            let inside = false;
            for (let i = 0; i < g.outer.length; i++) {
              if (Math.abs(g.outer[i][0]) <= limit && Math.abs(g.outer[i][1]) <= limit) { inside = true; break; }
            }
            if (!inside) continue;
            const st = polyStats(g.outer);
            if (st.area < 40) continue;
            const innerA = g.inners.reduce((s, r) => s + polyStats(r).area, 0);
            const netArea = Math.max(40, st.area - innerA);
            const pk = `${Math.round(st.cx / 10)},${Math.round(st.cy / 10)},${Math.round(netArea / 50)}`;
            if (seenPoly.has(pk)) continue;
            seenPoly.add(pk);
            waterPolys.push({ outer: g.outer, inners: g.inners, area: netArea, cx: st.cx, cy: st.cy, subtype: sub });
          }
        } else if (f.type === 2 && f.geom.length) {
          for (const line of f.geom) {
            if (line.length < 2) continue;
            const pts = line.map(pt => proj.toLocal(tile2lng(tx + pt[0] / ext, z), tile2lat(ty + pt[1] / ext, z)));
            let inside = false;
            for (let i = 0; i < pts.length; i++) {
              if (Math.abs(pts[i][0]) <= limit && Math.abs(pts[i][1]) <= limit) { inside = true; break; }
            }
            if (!inside) continue;
            const mid = pts[pts.length >> 1];
            const lk = `${Math.round(mid[0] / 8)},${Math.round(mid[1] / 8)},${pts.length}`;
            if (seenLine.has(lk)) continue;
            seenLine.add(lk);
            const cls = (sub === "river" || sub === "canal" || sub === "stream" || sub === "drain") ? sub : "canal";
            waterways.push({ pts, cls });
          }
        }
      }
    }
    return { waterPolys, waterways, release };
  }

  // === 3. TUM GLOBALBUILDINGATLAS LoD1 REAL BUILDING HEIGHTS (GeoParquet HTTP Range) ===
  function tumTileNameFor(lat, lng) {
    const lon0 = Math.floor(lng / 5) * 5;
    const lon1 = lon0 + 5;
    const lat0 = Math.floor(lat / 5) * 5;
    const lat1 = lat0 + 5;
    const fLon = v => (v >= 0 ? "e" : "w") + String(Math.abs(v)).padStart(3, "0");
    const fLat = v => (v >= 0 ? "n" : "s") + String(Math.abs(v)).padStart(2, "0");
    return `${fLon(lon0)}_${fLat(lat1)}_${fLon(lon1)}_${fLat(lat0)}.parquet`;
  }

  async function loadHyparquet() {
    if (hyparquetModsPromise) return hyparquetModsPromise;
    hyparquetModsPromise = Promise.all([
      import(HYPARQUET_URL),
      import(HYPARQUET_COMP_URL)
    ]).then(([hp, hc]) => ({ hp, compressors: hc.compressors })).catch(err => {
      hyparquetModsPromise = null;
      throw err;
    });
    return hyparquetModsPromise;
  }

  async function getTumMetadata(tileName, hp) {
    const url = `${TUM_GBA_BASE}/${tileName}`;
    if (tumMetaCache.has(url)) return tumMetaCache.get(url);
    const p = (async () => {
      const rawFile = await hp.asyncBufferFromUrl({ url });
      const file = hp.cachedAsyncBuffer(rawFile);
      const metadata = await hp.parquetMetadataAsync(file);
      return { file, metadata, tileName, url };
    })().catch(() => {
      tumMetaCache.delete(url);
      return null;
    });
    tumMetaCache.set(url, p);
    return p;
  }

  function parseWkbPolygons(raw, proj) {
    if (!raw) return [];
    // Handle decoded GeoJSON object if returned directly by a Parquet geometry extension
    if (typeof raw === "object" && !ArrayBuffer.isView(raw) && !(raw instanceof ArrayBuffer) && raw.coordinates) {
      const toLocalRing = r => r.map(pt => proj.toLocal(pt[0], pt[1]));
      if (raw.type === "Polygon" && raw.coordinates.length) {
        return [{ outer: toLocalRing(raw.coordinates[0]), inners: raw.coordinates.slice(1).map(toLocalRing) }];
      }
      if (raw.type === "MultiPolygon") {
        return raw.coordinates.filter(p => p.length).map(p => ({ outer: toLocalRing(p[0]), inners: p.slice(1).map(toLocalRing) }));
      }
      return [];
    }
    const bytes = raw instanceof Uint8Array ? raw : (ArrayBuffer.isView(raw) ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) : new Uint8Array(raw));
    if (bytes.byteLength < 9) return [];
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 0;
    const readGeom = () => {
      if (pos + 5 > dv.byteLength) return [];
      const le = dv.getUint8(pos++) === 1;
      let t = dv.getUint32(pos, le); pos += 4;
      const hasZ = !!(t & 0x80000000) || (t % 10000 >= 1000 && t % 10000 < 2000) || (t % 10000 >= 3000);
      const hasM = !!(t & 0x40000000) || (t % 10000 >= 2000);
      const hasSrid = !!(t & 0x20000000);
      if (hasSrid) pos += 4;
      const baseType = (t & 0xff) % 1000;
      const stride = 16 + (hasZ ? 8 : 0) + (hasM ? 8 : 0);
      const readRing = () => {
        if (pos + 4 > dv.byteLength) return [];
        const n = dv.getUint32(pos, le); pos += 4;
        const pts = [];
        for (let i = 0; i < n && pos + stride <= dv.byteLength; i++) {
          const lon = dv.getFloat64(pos, le);
          const lat = dv.getFloat64(pos + 8, le);
          pos += stride;
          pts.push(proj.toLocal(lon, lat));
        }
        return pts;
      };
      if (baseType === 3) {
        if (pos + 4 > dv.byteLength) return [];
        const nRings = dv.getUint32(pos, le); pos += 4;
        const rings = [];
        for (let i = 0; i < nRings; i++) rings.push(readRing());
        if (!rings.length || rings[0].length < 3) return [];
        return [{ outer: rings[0], inners: rings.slice(1).filter(r => r.length >= 3) }];
      }
      if (baseType === 6) {
        if (pos + 4 > dv.byteLength) return [];
        const nPolys = dv.getUint32(pos, le); pos += 4;
        const out = [];
        for (let i = 0; i < nPolys; i++) {
          const sub = readGeom();
          for (const p of sub) out.push(p);
        }
        return out;
      }
      return [];
    };
    try { return readGeom(); } catch { return []; }
  }

  function extractRgBbox(rg) {
    let minX = NaN, maxX = NaN, minY = NaN, maxY = NaN, lightBytes = 0, geomBytes = 0;
    for (const c of rg.columns || []) {
      const md = c.meta_data;
      if (!md || !md.path_in_schema) continue;
      const path = md.path_in_schema.join(".");
      if (path === "height" || path.startsWith("bbox.")) {
        lightBytes += Number(md.total_compressed_size || 0);
      } else if (path === "geometry") {
        geomBytes += Number(md.total_compressed_size || 0);
      }
      const st = md.statistics;
      if (!st) continue;
      const mn = st.min_value !== undefined ? Number(st.min_value) : Number(st.min);
      const mx = st.max_value !== undefined ? Number(st.max_value) : Number(st.max);
      if (path === "bbox.xmin") minX = mn;
      else if (path === "bbox.xmax") maxX = mx;
      else if (path === "bbox.ymin") minY = mn;
      else if (path === "bbox.ymax") maxY = mx;
    }
    return { minX, maxX, minY, maxY, lightBytes, geomBytes };
  }

  async function fetchTumLod1Heights(lat, lng, radiusM, proj, buildings) {
    const t0 = performance.now();
    const tileName = tumTileNameFor(lat, lng);
    const padR = Math.round(radiusM * 1.35);
    const [minLng, minLat] = proj.toLngLat(-padR, padR);
    const [maxLng, maxLat] = proj.toLngLat(padR, -padR);

    const run = async () => {
      const { hp, compressors } = await loadHyparquet();
      const metaObj = await getTumMetadata(tileName, hp);
      if (!metaObj || !metaObj.metadata || !metaObj.metadata.row_groups) return null;

      const { file, metadata } = metaObj;
      const matchedRgs = [];
      let rowCursor = 0;
      let totalBytes = 0, totalGeomBytes = 0;
      for (const rg of metadata.row_groups) {
        const nRows = Number(rg.num_rows || 0);
        const box = extractRgBbox(rg);
        if (!Number.isNaN(box.minX) && box.maxX >= minLng && box.minX <= maxLng && box.maxY >= minLat && box.minY <= maxLat) {
          matchedRgs.push({ rowStart: rowCursor, rowEnd: rowCursor + nRows, bytes: box.lightBytes, geomBytes: box.geomBytes });
          totalBytes += box.lightBytes;
          totalGeomBytes += box.geomBytes;
        }
        rowCursor += nRows;
      }

      // Safety budget: skip gracefully if > 10 MB metadata+height or > 6 row groups so site load never stalls
      if (matchedRgs.length === 0 || matchedRgs.length > 6 || totalBytes > 10 * 1024 * 1024) {
        return { matched: 0, newBuildings: [], totalTumInBbox: 0, rowGroups: matchedRgs.length, bytesKB: Math.round(totalBytes / 1024), elapsedMs: Math.round(performance.now() - t0), tileName, skipped: true };
      }

      // Fetch full WKB geometry footprints when within 12 MB budget (recovers missing Chinese residential compounds & factories!)
      const includeGeom = matchedRgs.length <= 4 && (totalBytes + totalGeomBytes) <= 12 * 1024 * 1024;
      const readCols = includeGeom ? ["height", "bbox", "geometry"] : ["height", "bbox"];

      const tumGrid = new Map();
      const cell = 18;
      let totalTumInBbox = 0;
      const newBuildings = [];

      for (const mrg of matchedRgs) {
        const rows = await hp.parquetReadObjects({
          file,
          metadata,
          rowStart: mrg.rowStart,
          rowEnd: mrg.rowEnd,
          columns: readCols,
          compressors
        });
        for (const r of rows) {
          const bb = r.bbox;
          const h = Number(r.height);
          if (!bb || !Number.isFinite(h) || h < 2.2 || h > 420) continue;
          if (bb.xmax < minLng || bb.xmin > maxLng || bb.ymax < minLat || bb.ymin > maxLat) continue;
          const cLon = (bb.xmin + bb.xmax) * 0.5;
          const cLat = (bb.ymin + bb.ymax) * 0.5;
          const [cx, cy] = proj.toLocal(cLon, cLat);
          const gx = Math.floor(cx / cell), gy = Math.floor(cy / cell);
          const k = gx + "," + gy;
          if (!tumGrid.has(k)) tumGrid.set(k, []);
          tumGrid.get(k).push({ cx, cy, h });
          totalTumInBbox++;

          if (includeGeom && r.geometry) {
            const polys = parseWkbPolygons(r.geometry, proj);
            for (const pg of polys) {
              if (!pg.outer || pg.outer.length < 3) continue;
              const st = polyStats(pg.outer);
              const innerA = pg.inners.reduce((s, rn) => s + polyStats(rn).area, 0);
              const netArea = Math.max(12, st.area - innerA);
              if (netArea < 16 || netArea > 65000) continue;
              const roundedH = Math.round(h * 10) / 10;
              newBuildings.push({
                outer: pg.outer,
                inners: pg.inners,
                area: netArea,
                cx: st.cx,
                cy: st.cy,
                height: roundedH,
                hasRealHeight: true,
                heightSource: "TUM-LoD1",
                floors: Math.max(1, Math.round(roundedH / 3.2)),
                use: "unk",
                name: "",
                source: "tum"
              });
            }
          }
        }
      }

      let matched = 0;
      for (const b of buildings) {
        if (b.hasRealHeight) continue;
        const gx = Math.floor(b.cx / cell), gy = Math.floor(b.cy / cell);
        let bestH = 0, bestD = 18.0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const list = tumGrid.get((gx + dx) + "," + (gy + dy));
            if (!list) continue;
            for (const t of list) {
              const d = Math.hypot(t.cx - b.cx, t.cy - b.cy);
              if (d < bestD) { bestD = d; bestH = t.h; }
            }
          }
        }
        if (bestH >= 2.2) {
          b.height = Math.round(bestH * 10) / 10;
          b.floors = Math.max(1, Math.round(b.height / 3.2));
          b.hasRealHeight = true;
          b.heightSource = "TUM-LoD1";
          matched++;
        }
      }
      const usedBytes = includeGeom ? (totalBytes + totalGeomBytes) : totalBytes;
      return { matched, newBuildings, includeGeom, totalTumInBbox, rowGroups: matchedRgs.length, bytesKB: Math.round(usedBytes / 1024), elapsedMs: Math.round(performance.now() - t0), tileName };
    };

    try {
      const timeoutP = new Promise(resolve => setTimeout(() => resolve(null), 9500));
      return await Promise.race([run(), timeoutP]);
    } catch {
      return null;
    }
  }

  // === 4. OPTIONAL USER-KEYED AMAP (高德) & TIANDITU (天地图) CONNECTORS ===
  async function geocodeChinaPlace(query) {
    const q = String(query || "").trim();
    if (!q) return null;
    const { amapKey, tdtKey } = getChinaKeys();

    if (amapKey) {
      try {
        // Try AMap geocode first, then place/text fallback for POI landmarks
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 5000);
        const u1 = `https://restapi.amap.com/v3/geocode/geo?address=${encodeURIComponent(q)}&key=${encodeURIComponent(amapKey)}`;
        const r1 = await fetch(u1, { signal: ctrl.signal });
        clearTimeout(tm);
        if (r1.ok) {
          const js = await r1.json();
          if (js && js.status === "1" && Array.isArray(js.geocodes) && js.geocodes.length > 0 && js.geocodes[0].location) {
            const g = js.geocodes[0];
            const [gLng, gLat] = g.location.split(",").map(Number);
            const [wLat, wLng] = NS.gcj02ToWgs84 ? NS.gcj02ToWgs84(gLat, gLng) : [gLat, gLng];
            return {
              name: g.formatted_address || q,
              city: typeof g.city === "string" ? g.city : "",
              lat: wLat,
              lng: wLng,
              radius: 600,
              provider: "AMap"
            };
          }
        }
      } catch {}

      try {
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 5000);
        const u2 = `https://restapi.amap.com/v3/place/text?keywords=${encodeURIComponent(q)}&offset=1&key=${encodeURIComponent(amapKey)}`;
        const r2 = await fetch(u2, { signal: ctrl.signal });
        clearTimeout(tm);
        if (r2.ok) {
          const js = await r2.json();
          if (js && js.status === "1" && Array.isArray(js.pois) && js.pois.length > 0 && js.pois[0].location) {
            const p = js.pois[0];
            const [gLng, gLat] = p.location.split(",").map(Number);
            const [wLat, wLng] = NS.gcj02ToWgs84 ? NS.gcj02ToWgs84(gLat, gLng) : [gLat, gLng];
            return { name: p.name || q, city: p.cityname || "", lat: wLat, lng: wLng, radius: 600, provider: "AMap" };
          }
        }
      } catch {}
    }

    if (tdtKey) {
      try {
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 5000);
        const ds = JSON.stringify({ keyWord: q });
        const u = `https://api.tianditu.gov.cn/geocoder?ds=${encodeURIComponent(ds)}&tk=${encodeURIComponent(tdtKey)}`;
        const res = await fetch(u, { signal: ctrl.signal });
        clearTimeout(tm);
        if (res.ok) {
          const js = await res.json();
          if (js && js.status === "0" && js.location && js.location.lat && js.location.lon) {
            return {
              name: js.location.keyWord || q,
              city: "",
              lat: Number(js.location.lat),
              lng: Number(js.location.lon),
              radius: 600,
              provider: "Tianditu"
            };
          }
        }
      } catch {}
    }

    return null;
  }

  function mapAmapPoiCategory(typecode, typeStr) {
    const tc = String(typecode || "");
    const ts = String(typeStr || "");
    if (tc.startsWith("0604") || ts.includes("超市") || ts.includes("便利")) return "supermarket";
    if (tc.startsWith("0607") || ts.includes("菜市场") || ts.includes("农贸")) return "marketplace";
    if (tc.startsWith("06")) return "shop";
    if (tc.startsWith("0505") || ts.includes("咖啡") || ts.includes("茶")) return "cafe";
    if (tc.startsWith("05")) return "restaurant";
    if (tc.startsWith("0901")) return "hospital";
    if (tc.startsWith("0902") || tc.startsWith("0903")) return "clinic";
    if (tc.startsWith("0906")) return "pharmacy";
    if (tc.startsWith("141204") || ts.includes("幼儿园")) return "kindergarten";
    if (tc.startsWith("141201") || ts.includes("大学")) return "university";
    if (tc.startsWith("1412")) return "school";
    if (tc.startsWith("1101")) return "park";
    if (tc.startsWith("1505") || tc.startsWith("1507")) return "transit";
    if (tc.startsWith("1405") || ts.includes("图书")) return "library";
    if (tc.startsWith("0806") || ts.includes("影院")) return "cinema";
    if (tc.startsWith("1401") || ts.includes("博物")) return "museum";
    if (tc.startsWith("0801") || ts.includes("运动") || ts.includes("体育") || ts.includes("健身")) return "sports_centre";
    return "shop";
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async function runBatched(items, concurrency, gapMs, fn) {
    const out = new Array(items.length);
    for (let i = 0; i < items.length; i += concurrency) {
      if (i > 0 && gapMs > 0) await sleep(gapMs);
      const slice = items.slice(i, i + concurrency);
      const res = await Promise.all(slice.map((item, j) => fn(item, i + j)));
      for (let j = 0; j < res.length; j++) out[i + j] = res[j];
    }
    return out;
  }

  function explainAmapError(code, info) {
    const c = String(code || "");
    const inf = String(info || "");
    if (c === "10009" || inf === "USERKEY_PLAT_NOMATCH") {
      return "Key 平台类型不匹配（请在控制台选择「Web服务」类型 Key）";
    }
    if (c === "10001" || inf === "INVALID_USER_KEY") {
      return "高德 Key 无效或未启用「Web服务」权限";
    }
    if (c === "10003" || c === "10044" || inf.includes("DAILY_QUERY_OVER_LIMIT")) {
      return "高德 Key 今日调用额度已用尽";
    }
    if (c === "10021" || inf.includes("CUQPS")) {
      return "高德并发超出 QPS 限制（请稍后重试）";
    }
    return inf ? `${inf}${c ? ` (${c})` : ""}` : "请求失败或返回空数据";
  }

  async function fetchChinaPois(lat, lng, radiusM, proj) {
    const { amapKey, tdtKey } = getChinaKeys();
    const searchR = Math.min(1800, Math.round(radiusM * 1.35));

    if (amapKey) {
      const [gLat, gLng] = NS.wgs84ToGcj02 ? NS.wgs84ToGcj02(lat, lng) : [lat, lng];
      const loc = `${gLng.toFixed(6)},${gLat.toFixed(6)}`;
      // 4 batched requests (2 concurrent, 350ms gap -> strictly <= 2 QPS for free AMap Web Service tier)
      const typeGroups = [
        "060400|060700|060100|050000", // Supermarkets, wet markets, retail, dining/cafes
        "090100|090200|090600|141200", // Hospitals, clinics, pharmacies, schools/kindergartens
        "150500|150700|110101|110105", // Metro, bus stops, parks, plazas
        "140500|140100|080601|080100"  // Libraries, museums, cinemas, sports/fitness
      ];
      const pois = [];
      const seen = new Set();

      const queryGroup = async (types, attempt = 0) => {
        try {
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), 5000);
          const url = `https://restapi.amap.com/v3/place/around?location=${loc}&radius=${searchR}&types=${encodeURIComponent(types)}&offset=25&page=1&extensions=base&key=${encodeURIComponent(amapKey)}`;
          const res = await fetch(url, { signal: ctrl.signal });
          clearTimeout(tm);
          if (!res.ok) return null;
          const js = await res.json();
          if (js && js.status !== "1" && (js.infocode === "10021" || String(js.info || "").includes("CUQPS")) && attempt < 1) {
            await sleep(750);
            return queryGroup(types, attempt + 1);
          }
          if (!js || js.status !== "1" || !Array.isArray(js.pois)) return js || null;
          for (const p of js.pois) {
            if (!p.location || seen.has(p.id)) continue;
            seen.add(p.id);
            const [pGLng, pGLat] = p.location.split(",").map(Number);
            const [wLat, wLng] = NS.gcj02ToWgs84 ? NS.gcj02ToWgs84(pGLat, pGLng) : [pGLat, pGLng];
            const [x, y] = proj.toLocal(wLng, wLat);
            pois.push({ x, y, cat: mapAmapPoiCategory(p.typecode, p.type), name: p.name || "", provider: "AMap" });
          }
          return js;
        } catch {
          return null;
        }
      };

      await runBatched(typeGroups, 2, 350, t => queryGroup(t, 0));
      if (pois.length > 0) return { pois, provider: "高德 POI" };
    }

    if (tdtKey) {
      const [minLng, minLat] = proj.toLngLat(-searchR, searchR);
      const [maxLng, maxLat] = proj.toLngLat(searchR, -searchR);
      const mapBound = `${minLng.toFixed(5)},${minLat.toFixed(5)},${maxLng.toFixed(5)},${maxLat.toFixed(5)}`;
      const queries = [
        { kw: "超市", cat: "supermarket" },
        { kw: "医院", cat: "hospital" },
        { kw: "学校", cat: "school" },
        { kw: "公园", cat: "park" },
        { kw: "公交", cat: "transit" },
        { kw: "餐厅", cat: "restaurant" },
        { kw: "文化", cat: "library" },
        { kw: "体育", cat: "sports_centre" }
      ];
      const pois = [];
      const seen = new Set();

      const queryTdt = async ({ kw, cat }, attempt = 0) => {
        try {
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), 5000);
          const postStr = JSON.stringify({ keyWord: kw, level: 15, mapBound, queryType: 2, start: 0, count: 15 });
          const url = `https://api.tianditu.gov.cn/v2/search?postStr=${encodeURIComponent(postStr)}&type=query&tk=${encodeURIComponent(tdtKey)}`;
          const res = await fetch(url, { signal: ctrl.signal });
          clearTimeout(tm);
          if (res.status === 429 && attempt < 1) {
            await sleep(900);
            return queryTdt({ kw, cat }, attempt + 1);
          }
          if (!res.ok) return;
          const js = await res.json();
          if (!js || !Array.isArray(js.pois)) return;
          for (const p of js.pois) {
            if (!p.lonlat) continue;
            const [lon, la] = p.lonlat.split(/[,\s]+/).map(Number);
            if (!Number.isFinite(lon) || !Number.isFinite(la)) continue;
            const key = `${p.name}|${lon.toFixed(4)},${la.toFixed(4)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const [x, y] = proj.toLocal(lon, la);
            pois.push({ x, y, cat, name: p.name || kw, provider: "Tianditu" });
          }
        } catch {}
      };

      await runBatched(queries, 2, 360, q => queryTdt(q, 0));
      if (pois.length > 0) return { pois, provider: "天地图 POI" };
    }

    return { pois: [], provider: "" };
  }

  async function testChinaKeys(amapKeyIn, tdtKeyIn, lat = 22.30152, lng = 113.35815) {
    const amapKey = String(amapKeyIn || "").trim();
    const tdtKey = String(tdtKeyIn || "").trim();
    const result = {
      amap: { configured: !!amapKey, ok: false, code: "", count: 0, message: "未填写高德 Key" },
      tdt: { configured: !!tdtKey, ok: false, code: "", count: 0, message: "未填写天地图 Key" }
    };

    if (amapKey) {
      try {
        const [gLat, gLng] = NS.wgs84ToGcj02 ? NS.wgs84ToGcj02(lat, lng) : [lat, lng];
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 5500);
        const url = `https://restapi.amap.com/v3/place/around?location=${gLng.toFixed(6)},${gLat.toFixed(6)}&radius=1200&types=${encodeURIComponent("060400|090100|050000|141200")}&offset=20&page=1&extensions=base&key=${encodeURIComponent(amapKey)}`;
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(tm);
        if (!res.ok) {
          result.amap.code = `HTTP ${res.status}`;
          result.amap.message = `网络异常 HTTP ${res.status}`;
        } else {
          const js = await res.json();
          if (js && js.status === "1") {
            const cnt = Array.isArray(js.pois) ? js.pois.length : Number(js.count || 0);
            result.amap.ok = true;
            result.amap.code = String(js.infocode || "10000");
            result.amap.count = cnt;
            result.amap.message = `✓ 连接正常（实测周边返回 ${cnt} 条 POI）`;
          } else {
            result.amap.code = String((js && js.infocode) || "ERR");
            result.amap.message = `⚠ ${explainAmapError(js && js.infocode, js && js.info)}`;
          }
        }
      } catch (err) {
        result.amap.code = "NET_ERR";
        result.amap.message = `⚠ 请求失败：${err && err.message ? err.message : "网络或 CORS 超时"}`;
      }
    }

    if (tdtKey) {
      try {
        await sleep(150);
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 5500);
        const dLng = 0.012, dLat = 0.011;
        const mapBound = `${(lng - dLng).toFixed(5)},${(lat - dLat).toFixed(5)},${(lng + dLng).toFixed(5)},${(lat + dLat).toFixed(5)}`;
        const postStr = JSON.stringify({ keyWord: "超市", level: 15, mapBound, queryType: 2, start: 0, count: 10 });
        const url = `https://api.tianditu.gov.cn/v2/search?postStr=${encodeURIComponent(postStr)}&type=query&tk=${encodeURIComponent(tdtKey)}`;
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(tm);
        if (!res.ok) {
          result.tdt.code = `HTTP ${res.status}`;
          result.tdt.message = res.status === 429 ? "⚠ 天地图并发限流 (HTTP 429)，请稍候重试" : `⚠ 天地图接口返回 HTTP ${res.status}`;
        } else {
          const js = await res.json();
          const code = js && js.status ? String(js.status.infocode ?? "") : "";
          const msg = js && js.status ? String(js.status.cndesc || "") : "";
          if (js && Array.isArray(js.pois)) {
            result.tdt.ok = true;
            result.tdt.code = code || "1000";
            result.tdt.count = js.pois.length;
            result.tdt.message = `✓ 连接正常（实测返回 ${js.pois.length} 条 POI）`;
          } else {
            result.tdt.code = code || "ERR";
            result.tdt.message = `⚠ ${msg || "Key 无效、权限未开通或周边无结果"}`;
          }
        }
      } catch (err) {
        result.tdt.code = "NET_ERR";
        result.tdt.message = `⚠ 请求失败：${err && err.message ? err.message : "网络或超时"}`;
      }
    }

    return result;
  }

  NS.CHINA_ENRICH = {
    getChinaKeys,
    setChinaKeys,
    testChinaKeys,
    getLatestOvertureRelease,
    fetchOvertureBuildings,
    fetchOvertureRoads,
    fetchOvertureWater,
    fetchTumLod1Heights,
    geocodeChinaPlace,
    fetchChinaPois
  };
})(window.LandNap);
