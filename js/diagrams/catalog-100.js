window.LandNap = window.LandNap || {};

(function (NS) {
  // COMPLETE 100-DIAGRAM CATALOG (All 11 Categories: 84 2D + 16 3D/Axonometric = 100 Total!)
  const CATEGORIES = [
    {
      id: "movement", name: "01 交通与可达性", en: "Movement & Access", count: 16,
      items: [
        { id: "d001", code: "01", name: "道路与街道分级", en: "Roads & Streets", dim: "2D", tier: "FREE" },
        { id: "d002", code: "02", name: "步行慢行网络", en: "Pedestrian Network", dim: "2D", tier: "PRO" },
        { id: "d003", code: "03", name: "公交站点与覆盖半径", en: "Transit Access", dim: "2D", tier: "PRO" },
        { id: "d004", code: "04", name: "场地出入口与车行可达", en: "Access Analysis", dim: "2D", tier: "PRO" },
        { id: "d005", code: "05", name: "5/10/15min 步行等时圈", en: "Walk Accessibility", dim: "2D", tier: "PRO" },
        { id: "d006", code: "06", name: "驻留空间与节点连接", en: "Stay Places & Connections", dim: "2D", tier: "MAX" },
        { id: "d007", code: "07", name: "路网中心度与穿行核", en: "Central & Accessible", dim: "2D", tier: "MAX" },
        { id: "d008", code: "08", name: "路网拓扑关联场", en: "Street Connection Field", dim: "2D", tier: "PRO" },
        { id: "d009", code: "09", name: "交叉口等级与节点密度", en: "Node Analysis", dim: "2D", tier: "PRO" },
        { id: "d010", code: "10", name: "主次街道活力走廊", en: "Street Corridors", dim: "2D", tier: "PRO" },
        { id: "d011", code: "11", name: "卫星白化四色综合解读", en: "Satellite 4-Color Reading", dim: "2D", tier: "PRO" },
        { id: "d012", code: "12", name: "街道朝向玫瑰图", en: "Orientation Rose", dim: "2D", tier: "PRO" },
        { id: "d013", code: "13", name: "骑行绿道网络", en: "Cycling Network", dim: "2D", tier: "MAX" },
        { id: "d014", code: "14", name: "无障碍平顺可达性", en: "Step-free Access", dim: "2D", tier: "MAX" },
        { id: "d015", code: "15", name: "停车设施与车流压力", en: "Parking & Cars", dim: "2D", tier: "MAX" },
        { id: "d016", code: "16", name: "道路限速与过街节点", en: "Speed & Crossings", dim: "2D", tier: "MAX" }
      ]
    },
    {
      id: "builtform", name: "02 建筑形态与肌理", en: "Built Form & Growth", count: 11,
      items: [
        { id: "d017", code: "17", name: "城市肌理图底关系 A", en: "Urban Fabric (Figure-Ground)", dim: "2D", tier: "FREE" },
        { id: "d018", code: "18", name: "城市肌理反白夜色 B", en: "Urban Fabric · Inverse", dim: "2D", tier: "PRO" },
        { id: "d019", code: "19", name: "街区肌理聚类概括", en: "Urban Fabric · Generalisation", dim: "2D", tier: "MAX" },
        { id: "d020", code: "20", name: "诺利地图 (公共空间连续性)", en: "Nolli Map", dim: "2D", tier: "MAX" },
        { id: "d021", code: "21", name: "建筑覆盖密度格网热力", en: "Building Density", dim: "2D", tier: "PRO" },
        { id: "d022", code: "22", name: "建筑体量形态类型学", en: "Building Typology", dim: "2D", tier: "PRO" },
        { id: "d023", code: "23", name: "密度×绿地双变量蜂窝图", en: "Bivariate Hex Grid", dim: "2D", tier: "MAX" },
        { id: "d024", code: "24", name: "城乡历史生长演变 (1985-2026)", en: "Urban Growth", dim: "2D", tier: "MAX" },
        { id: "d025", code: "25", name: "沿街贴线率与界面连续度", en: "Street Wall", dim: "2D", tier: "MAX" },
        { id: "d026", code: "26", name: "典型街道高宽比剖面 (4组H/W)", en: "Street Sections", dim: "2D", tier: "MAX" },
        { id: "d027", code: "27", name: "北/东/南/西四向场地天际线", en: "Skyline Panorama", dim: "2D", tier: "MAX" }
      ]
    },
    {
      id: "people", name: "03 人群与人口", en: "People & Population", count: 3,
      items: [
        { id: "d028", code: "28", name: "建筑人口密度气泡图", en: "Population Density", dim: "2D", tier: "PRO" },
        { id: "d029", code: "29", name: "全龄段客群活动构成", en: "Population Composition", dim: "2D", tier: "PRO" },
        { id: "d030", code: "30", name: "1970-2025 人口年龄金字塔", en: "Population Pyramid", dim: "2D", tier: "PRO" }
      ]
    },
    {
      id: "landuse", name: "04 用地与控规", en: "Land Use & Zoning", count: 5,
      items: [
        { id: "d031", code: "31", name: "功能分区图 A (街区设色)", en: "Functional Areas", dim: "2D", tier: "FREE" },
        { id: "d032", code: "32", name: "功能分区图 B (建筑设色)", en: "Functional Areas · B", dim: "2D", tier: "PRO" },
        { id: "d033", code: "33", name: "首层业态与双圆放大镜", en: "Building Uses · 2 Loupes", dim: "2D", tier: "PRO" },
        { id: "d034", code: "34", name: "控规指标分区 (容积率/限高)", en: "Zoning Plan", dim: "2D", tier: "MAX" },
        { id: "d035", code: "35", name: "功能混合度熵值分布", en: "Zoning Mix · B", dim: "2D", tier: "MAX" }
      ]
    },
    {
      id: "amenities", name: "05 配套与活力", en: "Amenities & Activity", count: 11,
      items: [
        { id: "d036", code: "36", name: "生活配套 POI 分类地图", en: "POI Type Map", dim: "2D", tier: "PRO" },
        { id: "d037", code: "37", name: "绿地生态负形抠图", en: "Green Cut-out", dim: "2D", tier: "PRO" },
        { id: "d038", code: "38", name: "商业与生活核密度热力", en: "POI Density Heat", dim: "2D", tier: "PRO" },
        { id: "d039", code: "39", name: "绿美生态增量对比", en: "Greening Change", dim: "2D", tier: "PRO" },
        { id: "d040", code: "40", name: "多级活力中心引力圈", en: "Activity Centres", dim: "2D", tier: "PRO" },
        { id: "d041", code: "41", name: "公服设施 Voronoi 服务域", en: "Service Territories", dim: "2D", tier: "PRO" },
        { id: "d042", code: "42", name: "全要素引线标注总图", en: "Annotated Map", dim: "2D", tier: "PRO" },
        { id: "d043", code: "43", name: "24小时分时消费活力图谱", en: "Places & Times (24h)", dim: "2D", tier: "MAX" },
        { id: "d044", code: "44", name: "城市多维数据雷达节点", en: "Urban Data · Nodes", dim: "2D", tier: "MAX" },
        { id: "d045", code: "45", name: "夜间照明与夜经济热力", en: "Light at Night", dim: "2D", tier: "MAX" },
        { id: "d046", code: "46", name: "三级递进区位演进推导", en: "3-Level Location Evolution", dim: "2D", tier: "PRO" }
      ]
    },
    {
      id: "sunclimate", name: "06 日照与气候", en: "Sun & Climate", count: 6,
      items: [
        { id: "d047", code: "47", name: "赤平投影太阳轨迹与阴影", en: "Stereographic Sun Path", dim: "2D", tier: "PRO" },
        { id: "d048", code: "48", name: "NASA十年温湿雨光气候三联图", en: "Climate Chart (NASA POWER)", dim: "2D", tier: "PRO" },
        { id: "d049", code: "49", name: "春夏秋冬四季 14:00 体感与阴影", en: "Four Seasons · 2 PM", dim: "2D", tier: "MAX" },
        { id: "d050", code: "50", name: "城市热岛效应 (UHI) 估算场", en: "Urban Heat · Estimate", dim: "2D", tier: "PRO" },
        { id: "d051", code: "51", name: "热岛×绿地冷岛耦合矩阵", en: "Heat × Green Bivariate", dim: "2D", tier: "MAX" },
        { id: "d052", code: "52", name: "冬至日地面累计日照时数图", en: "Direct Sun-Hours Map", dim: "2D", tier: "MAX" }
      ]
    },
    {
      id: "windsound", name: "07 风环境与声环境", en: "Wind & Sound", count: 6,
      items: [
        { id: "d053", code: "53", name: "主导风玫瑰与二维风廊模拟", en: "Wind · Flow Simulation", dim: "2D", tier: "MAX" },
        { id: "d054", code: "54", name: "背风静风区与街道峡谷加速区", en: "Sheltered & Windy Ground", dim: "2D", tier: "PRO" },
        { id: "d055", code: "55", name: "道路交通噪音分贝场 dB(A)", en: "Noise Analysis", dim: "2D", tier: "PRO" },
        { id: "d056", code: "56", name: "声景等高波纹图解", en: "Aural Topography", dim: "2D", tier: "MAX" },
        { id: "d057", code: "57", name: "蓝绿保护线与退界管控图", en: "Planning Limits", dim: "2D", tier: "PRO" },
        { id: "d058", code: "58", name: "室外人体微气候热舒适度 (UTCI)", en: "Microclimate Comfort", dim: "2D", tier: "MAX" }
      ]
    },
    {
      id: "landscape", name: "08 景观与蓝绿系统", en: "Landscape & Green", count: 9,
      items: [
        { id: "d059", code: "59", name: "区域绿地系统总图", en: "Green Masterplan", dim: "2D", tier: "PRO" },
        { id: "d060", code: "60", name: "乔木冠层与林荫遮阳率", en: "Tree Canopy & Shade", dim: "2D", tier: "PRO" },
        { id: "d061", code: "61", name: "林荫街道与行道树走廊", en: "Street Trees", dim: "2D", tier: "PRO" },
        { id: "d062", code: "62", name: "乡土适生植物群落分区", en: "Tree Species & Flora", dim: "2D", tier: "PRO" },
        { id: "d063", code: "63", name: "300m见绿·公园步行可达圈", en: "Green Access", dim: "2D", tier: "PRO" },
        { id: "d064", code: "64", name: "开放空间尺度与性格图谱", en: "Open Space Character", dim: "2D", tier: "PRO" },
        { id: "d065", code: "65", name: "生态斑块与生物廊道连接度", en: "Ecological Connectivity", dim: "2D", tier: "PRO" },
        { id: "d066", code: "66", name: "海绵城市：透水与硬质铺装比", en: "Permeable & Sealed", dim: "2D", tier: "PRO" },
        { id: "d067", code: "67", name: "地表径流汇水与雨水花园布局", en: "Watershed & Rain Gardens", dim: "2D", tier: "MAX" }
      ]
    },
    {
      id: "terrain", name: "09 地形与竖向", en: "Terrain", count: 3,
      items: [
        { id: "d068", code: "68", name: "高程分层设色与等高线图", en: "Topography & Contours", dim: "2D", tier: "PRO" },
        { id: "d069", code: "69", name: "坡度分级与坡向竖向分析", en: "Slope & Aspect", dim: "2D", tier: "PRO" },
        { id: "d070", code: "70", name: "南北/东西十字地形剖面图", en: "Terrain Cross-Sections", dim: "2D", tier: "PRO" }
      ]
    },
    {
      id: "contextboards", name: "10 区位与综合图板", en: "Context & Synthesis", count: 14,
      items: [
        { id: "d071", code: "71", name: "宏观区域区位图", en: "Macro Location", dim: "2D", tier: "PRO" },
        { id: "d072", code: "72", name: "城市片区肌理关联图", en: "City Context", dim: "2D", tier: "PRO" },
        { id: "d073", code: "73", name: "绿地与水系基底图", en: "Green & Water", dim: "2D", tier: "FREE" },
        { id: "d074", code: "74", name: "多系统综合叠加分析图", en: "Combined Overlay", dim: "2D", tier: "PRO" },
        { id: "d075", code: "75", name: "九宫格多维场地认知图集", en: "Context Mapping Atlas", dim: "2D", tier: "MAX" },
        { id: "d076", code: "76", name: "核心总图+四圆局部放大展板", en: "Site Inset Board (4 Loupes)", dim: "2D", tier: "MAX" },
        { id: "d077", code: "77", name: "8向视线通廊与视点扇面分析", en: "Visual Cones Analysis", dim: "2D", tier: "MAX" },
        { id: "d078", code: "78", name: "机遇与限制空间落位 (SWOT)", en: "Opportunities & Constraints", dim: "2D", tier: "MAX" },
        { id: "d079", code: "79", name: "凯文·林奇城市意象五要素", en: "Image of the City (Lynch)", dim: "2D", tier: "MAX" },
        { id: "d080", code: "80", name: "场地保留、织补与更新策略", en: "Keep & Change", dim: "2D", tier: "MAX" },
        { id: "d081", code: "81", name: "肌理正负形与密度四联比对", en: "Fabric Quartet Compare", dim: "2D", tier: "MAX" },
        { id: "d082", code: "82", name: "步行/骑行/车行多模等时对比", en: "Multimodal Isochrones", dim: "2D", tier: "PRO" },
        { id: "d083", code: "83", name: "Google Earth实景×矢量双联对照", en: "Satellite vs Vector Split", dim: "2D", tier: "PRO" },
        { id: "d084", code: "84", name: "本地经济与场地全指标仪表盘", en: "Economy & Site KPI Board", dim: "2D", tier: "PRO" }
      ]
    },
    {
      id: "axon3d", name: "11 三维与轴测系列", en: "3D & Axonometric", count: 16,
      items: [
        { id: "d085", code: "85", name: "城市文脉轴测 (高度分级设色)", en: "Urban Context Axonometric", dim: "3D", tier: "FREE" },
        { id: "d086", code: "86", name: "纯净等轴测体块白模", en: "Isometric Massing", dim: "3D", tier: "PRO" },
        { id: "d087", code: "87", name: "建筑高度层数热力轴测", en: "Building Heights Axon", dim: "3D", tier: "PRO" },
        { id: "d088", code: "88", name: "钴蓝技术线稿消隐轴测", en: "Blueprint Line Axonometric", dim: "3D", tier: "MAX" },
        { id: "d089", code: "89", name: "极简黑白建筑线稿轴测", en: "Monochrome Line Axonometric", dim: "3D", tier: "MAX" },
        { id: "d090", code: "90", name: "轴测引注+四圆局部放大镜", en: "Axonometric 4-Loupe Callouts", dim: "3D", tier: "MAX" },
        { id: "d091", code: "91", name: "城市四层爆炸轴测图解", en: "4-Tier Exploded Urban Axon", dim: "3D", tier: "MAX" },
        { id: "d092", code: "92", name: "景观五层生态拆解爆炸轴测", en: "5-Tier Landscape Layers Axon", dim: "3D", tier: "MAX" },
        { id: "d093", code: "93", name: "三维太阳轨迹穹顶×季风复合轴测", en: "Sun & Wind Axonometric", dim: "3D", tier: "PRO" },
        { id: "d094", code: "94", name: "2m/14m/28m 三维风场流线轴测", en: "Wind · 3D Multi-Level Flow", dim: "3D", tier: "MAX" },
        { id: "d095", code: "95", name: "交通与慢行圆盘分层轴测", en: "Transit Layers Disc Axon", dim: "3D", tier: "MAX" },
        { id: "d096", code: "96", name: "首层公共开放空间轴测", en: "Public Realm Axonometric", dim: "3D", tier: "MAX" },
        { id: "d097", code: "97", name: "积极活力空间 vs 消极灰空间轴测", en: "Active & Lost Spaces Axon", dim: "3D", tier: "MAX" },
        { id: "d098", code: "98", name: "春季繁花插画风街区轴测", en: "Illustrated Site Block (Spring)", dim: "3D", tier: "MAX" },
        { id: "d099", code: "99", name: "三维地形线框网格与体块轴测", en: "Terrain Wireframe Axon", dim: "3D", tier: "PRO" },
        { id: "d100", code: "100", name: "低空无人机鸟瞰透视体块", en: "Bird's-Eye Perspective", dim: "3D", tier: "PRO" }
      ]
    }
  ];

  const ALL_ITEMS = [];
  CATEGORIES.forEach(cat => cat.items.forEach(it => ALL_ITEMS.push(Object.assign({ catId: cat.id, catName: cat.name }, it))));

  const PRESET_BUNDLES = {
    starter8: {
      name: "神湾景观规划精选 8 图 (推荐默认)",
      ids: ["d046", "d011", "d001", "d031", "d073", "d047", "d092", "d093"]
    },
    free5: {
      name: "经典基础 5 图 (对标官方 Free)",
      ids: ["d001", "d017", "d031", "d073", "d085"]
    },
    landscape18: {
      name: "景观与城市设计深度 18 图",
      ids: ["d046", "d011", "d001", "d005", "d017", "d021", "d029", "d031", "d043", "d047", "d048", "d053", "d059", "d065", "d068", "d078", "d091", "d092"]
    },
    all100: {
      name: "全量百图系统 (100 张全选)",
      ids: ALL_ITEMS.map(x => x.id)
    }
  };

  NS.CATEGORIES = CATEGORIES;
  NS.ALL_ITEMS = ALL_ITEMS;
  NS.PRESET_BUNDLES = PRESET_BUNDLES;
})(window.LandNap);
