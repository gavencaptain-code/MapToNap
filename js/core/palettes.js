window.LandNap = window.LandNap || {};

(function (NS) {
  // All 25 Official MapToNap Curated HEX Color Palettes + 2 Signature Custom Studio Palettes (Total 27)
  const PALETTES = [
    // Signature Studio Palettes
    {
      id: "peacock_amber", group: "工作室精选", name: "孔雀蓝·焦糖橙",
      bg: "#FBF7F2", paper: "#FFFFFF", ink: "#18222B", muted: "#6E737B", accent: "#C83428",
      bldg: "#B8B3C2", bldgStroke: "#9E98AA", road1: "#CF640C", road2: "#E5AA78", road3: "#EED0B2", road4: "#F1CDC1",
      water: "#0E778B", green: "#EFE6D2", park: "#D8E5D3",
      zones: ["#CF640C", "#0E778B", "#E5AA78", "#8C7FD1", "#6BA38B", "#C83428"]
    },
    {
      id: "urban_4color", group: "工作室精选", name: "四色城市设计",
      bg: "#F7F8FA", paper: "#FFFFFF", ink: "#1B2530", muted: "#64748B", accent: "#D61F69",
      bldg: "#E2E6EC", bldgStroke: "#CBD5E1", road1: "#D61F69", road2: "#3672B8", road3: "#94A3B8", road4: "#DCE2EA",
      water: "#2E9E76", green: "#5AC18E", park: "#3BB078",
      zones: ["#E66F19", "#228B5B", "#D61F69", "#6852B3", "#2F6DB8", "#F59B38"]
    },

    // Group 1: 图底关系 (Figure-Ground — 7 Palettes)
    {
      id: "fg_classic_bw", group: "图底关系", name: "经典黑白",
      bg: "#FFFFFF", paper: "#FFFFFF", ink: "#111111", muted: "#8A8A86", accent: "#E8413A",
      bldg: "#111111", bldgStroke: "#111111", road1: "#555552", road2: "#8A8A86", road3: "#C8C8C4", road4: "#E6E6E2",
      water: "#DCE6EC", green: "#EDF2EC", park: "#DDE8DC",
      zones: ["#111111", "#E8413A", "#555552", "#8A8A86", "#B8B8B4", "#D8D8D4"]
    },
    {
      id: "fg_night_inv", group: "图底关系", name: "反白夜色",
      bg: "#111111", paper: "#141619", ink: "#F2F2EE", muted: "#80807C", accent: "#E8413A",
      bldg: "#F2F2EE", bldgStroke: "#FFFFFF", road1: "#80807C", road2: "#52524F", road3: "#333330", road4: "#242422",
      water: "#1C2E3D", green: "#1B2E24", park: "#233D2E",
      zones: ["#F2F2EE", "#E8413A", "#F2C14E", "#6FC3E8", "#8E86FF", "#80807C"]
    },
    {
      id: "fg_kraft", group: "图底关系", name: "牛皮纸",
      bg: "#F4EFE6", paper: "#F8F4EC", ink: "#3A2C1C", muted: "#A08E78", accent: "#C0573A",
      bldg: "#3A2C1C", bldgStroke: "#2B2014", road1: "#7A654E", road2: "#A08E78", road3: "#CBBBA6", road4: "#E2D7C7",
      water: "#B7CAD0", green: "#D4DCC8", park: "#C5D1B6",
      zones: ["#C0573A", "#3A2C1C", "#7A654E", "#6E8B7B", "#D49B54", "#A08E78"]
    },
    {
      id: "fg_navy", group: "图底关系", name: "海军蓝",
      bg: "#F3F6FA", paper: "#FFFFFF", ink: "#1F3B5C", muted: "#8C9AAB", accent: "#E07A2F",
      bldg: "#1F3B5C", bldgStroke: "#162B44", road1: "#4C6C8E", road2: "#8C9AAB", road3: "#C3CEDB", road4: "#DEE5EE",
      water: "#BDD3E6", green: "#DCE8E2", park: "#C9DDD3",
      zones: ["#1F3B5C", "#E07A2F", "#4C6C8E", "#5E9B8A", "#D9A441", "#8C9AAB"]
    },
    {
      id: "fg_vermilion", group: "图底关系", name: "朱红",
      bg: "#FFFFFF", paper: "#FFFFFF", ink: "#1A1A1A", muted: "#8A8A86", accent: "#E8413A",
      bldg: "#E8413A", bldgStroke: "#C7302A", road1: "#1A1A1A", road2: "#7A7A76", road3: "#C2C2BE", road4: "#E5E5E1",
      water: "#D9E6EC", green: "#EAEFEA", park: "#DAE5DA",
      zones: ["#E8413A", "#1A1A1A", "#F29B76", "#5C768D", "#8A8A86", "#D2D2CE"]
    },
    {
      id: "fg_forest_ink", group: "图底关系", name: "墨绿",
      bg: "#EEF3EE", paper: "#F7FAF7", ink: "#1F5C46", muted: "#8EA096", accent: "#E07A2F",
      bldg: "#1F5C46", bldgStroke: "#164433", road1: "#4E8A72", road2: "#8EA096", road3: "#C2D1C8", road4: "#DCE6DF",
      water: "#B8D4DC", green: "#CFE0D3", park: "#BDD4C2",
      zones: ["#1F5C46", "#E07A2F", "#4E8A72", "#D9A441", "#3D7382", "#8EA096"]
    },
    {
      id: "fg_midnight_gold", group: "图底关系", name: "午夜紫金",
      bg: "#1A1033", paper: "#150D2A", ink: "#F2C14E", muted: "#8C82A8", accent: "#FF6B6B",
      bldg: "#F2C14E", bldgStroke: "#FFD670", road1: "#8C82A8", road2: "#584E75", road3: "#382F54", road4: "#271F3F",
      water: "#182F4D", green: "#1D3B38", park: "#244A45",
      zones: ["#F2C14E", "#FF6B6B", "#70D6FF", "#9B87F5", "#52B788", "#8C82A8"]
    },

    // Group 2: 功能分区 (Functional Areas — 7 Palettes)
    {
      id: "lu_vivid", group: "功能分区", name: "明快",
      bg: "#FFFFFF", paper: "#FFFFFF", ink: "#1E242B", muted: "#7E8791", accent: "#E8413A",
      bldg: "#E6E8EC", bldgStroke: "#CFD4DC", road1: "#333B44", road2: "#7E8791", road3: "#C5CBD3", road4: "#E5E8EC",
      water: "#9CC9E8", green: "#B8DEC2", park: "#9ED1AC",
      zones: ["#F2C86B", "#E8768C", "#8C7FD1", "#7FB0D9", "#7BC496", "#A69378"]
    },
    {
      id: "lu_terracotta", group: "功能分区", name: "赤陶",
      bg: "#F7F5F1", paper: "#FFFFFF", ink: "#2B2623", muted: "#8A7E6B", accent: "#C8553D",
      bldg: "#E5E0D8", bldgStroke: "#CFC7BC", road1: "#5A5047", road2: "#8A7E6B", road3: "#C9C0B3", road4: "#E4DDD3",
      water: "#8FAEC0", green: "#B6C9BB", park: "#9BB5A4",
      zones: ["#E7B27A", "#C8553D", "#5E7C8A", "#9BB5A4", "#8A7E6B", "#D98A6C"]
    },
    {
      id: "lu_night", group: "功能分区", name: "夜景",
      bg: "#111316", paper: "#15181C", ink: "#F0F2F5", muted: "#7D8590", accent: "#FF6F7D",
      bldg: "#262B33", bldgStroke: "#363D47", road1: "#9CA5B2", road2: "#58616E", road3: "#323842", road4: "#21262E",
      water: "#1A384D", green: "#1B362B", park: "#224536",
      zones: ["#E8C46A", "#FF6F7D", "#8E86FF", "#6FC3E8", "#5AD19A", "#B2A38C"]
    },
    {
      id: "lu_red_grey", group: "功能分区", name: "红灰极简",
      bg: "#FFFFFF", paper: "#FFFFFF", ink: "#1A1A1A", muted: "#7A7A78", accent: "#E8413A",
      bldg: "#D9D9D6", bldgStroke: "#BFBFBC", road1: "#1A1A1A", road2: "#7A7A78", road3: "#C4C4C0", road4: "#E6E6E3",
      water: "#D2DFE6", green: "#E2E8E2", park: "#D2DED2",
      zones: ["#E8413A", "#4A4A48", "#8C8C88", "#F08C86", "#B8B8B4", "#2B2B29"]
    },
    {
      id: "lu_mint_coral", group: "功能分区", name: "薄荷珊瑚",
      bg: "#F4F7F6", paper: "#FFFFFF", ink: "#1E2D2F", muted: "#7D9194", accent: "#F0956A",
      bldg: "#DFE6E5", bldgStroke: "#C7D2D0", road1: "#3E7C8C", road2: "#7D9194", road3: "#C0CECF", road4: "#E0E8E8",
      water: "#9CC9D8", green: "#B8DEC9", park: "#9CC9B7",
      zones: ["#9CC9B7", "#F0956A", "#3E7C8C", "#C3B1E1", "#E8C97A", "#B7AD97"]
    },
    {
      id: "lu_mediterranean", group: "功能分区", name: "地中海",
      bg: "#FBF7F2", paper: "#FFFFFF", ink: "#1E2A38", muted: "#7F8B99", accent: "#EE6352",
      bldg: "#E8E2DA", bldgStroke: "#D2C9BE", road1: "#3F88C5", road2: "#8CA2B5", road3: "#CBD4DC", road4: "#E8ECEF",
      water: "#73B3DC", green: "#B7D6D1", park: "#9BC1BC",
      zones: ["#F4D35E", "#EE6352", "#3F88C5", "#9BC1BC", "#8D6A9F", "#E59866"]
    },
    {
      id: "lu_mist_blue", group: "功能分区", name: "雾蓝",
      bg: "#F2F4F7", paper: "#FFFFFF", ink: "#1E293B", muted: "#6B7A8F", accent: "#FF7A59",
      bldg: "#DCE2EC", bldgStroke: "#C4CEE0", road1: "#2D4A73", road2: "#6B7A8F", road3: "#BCC6D6", road4: "#DFE5EE",
      water: "#9AB6D9", green: "#C2D6CF", park: "#ABC6BD",
      zones: ["#B8C4D6", "#FF7A59", "#2D4A73", "#9C89B8", "#6CA69E", "#E2B467"]
    },

    // Group 3: 道路交通 (Roads & Circulation — 6 Palettes)
    {
      id: "rd_navy", group: "道路交通", name: "交通海军蓝",
      bg: "#F6F8FB", paper: "#FFFFFF", ink: "#1F3B5C", muted: "#7B8DA3", accent: "#E07A2F",
      bldg: "#E5EAF0", bldgStroke: "#CFD8E3", road1: "#1F3B5C", road2: "#4C6C8E", road3: "#A9B9CA", road4: "#DCE4EE",
      water: "#C2D8EC", green: "#DFECE4", park: "#CCE0D4",
      zones: ["#1F3B5C", "#E07A2F", "#4C6C8E", "#5E9B8A", "#A9B9CA", "#D9A441"]
    },
    {
      id: "rd_night", group: "道路交通", name: "交通夜色",
      bg: "#0F1114", paper: "#14171C", ink: "#F2F2EE", muted: "#737A86", accent: "#FF5A4E",
      bldg: "#1E2229", bldgStroke: "#2A303A", road1: "#FF5A4E", road2: "#F2F2EE", road3: "#828A96", road4: "#383E48",
      water: "#162A3B", green: "#172B22", park: "#1E382C",
      zones: ["#FF5A4E", "#F2F2EE", "#F2C14E", "#6FC3E8", "#8E86FF", "#565C66"]
    },
    {
      id: "rd_red_arterial", group: "道路交通", name: "红色主干",
      bg: "#FFFFFF", paper: "#FFFFFF", ink: "#1A1A1A", muted: "#888884", accent: "#E8413A",
      bldg: "#ECECE8", bldgStroke: "#D6D6D2", road1: "#E8413A", road2: "#1A1A1A", road3: "#A8A8A6", road4: "#E2E2DE",
      water: "#D5E4EC", green: "#E6EFE6", park: "#D4E4D4",
      zones: ["#E8413A", "#1A1A1A", "#6E6E6A", "#F29979", "#4C7A8C", "#B8B8B4"]
    },
    {
      id: "rd_coffee", group: "道路交通", name: "咖啡暖棕",
      bg: "#F4EFE6", paper: "#FAF6F0", ink: "#422D1B", muted: "#8C6A48", accent: "#C0573A",
      bldg: "#E6DDD0", bldgStroke: "#D2C5B2", road1: "#5A3E26", road2: "#8C6A48", road3: "#C2AE94", road4: "#E2D6C5",
      water: "#B9CED4", green: "#D8E0CC", park: "#C6D3B6",
      zones: ["#5A3E26", "#C0573A", "#8C6A48", "#5E8276", "#D49B54", "#C2AE94"]
    },
    {
      id: "rd_forest", group: "道路交通", name: "森林绿橙",
      bg: "#F3F7F4", paper: "#FFFFFF", ink: "#194535", muted: "#6F8E80", accent: "#E07A2F",
      bldg: "#E1EAE4", bldgStroke: "#CAD9CF", road1: "#1F5C46", road2: "#4E8A72", road3: "#A9C4B6", road4: "#DAE6DF",
      water: "#B5D5E0", green: "#CCE2D3", park: "#B6D6C0",
      zones: ["#1F5C46", "#E07A2F", "#4E8A72", "#3B7A8C", "#D9A441", "#A9C4B6"]
    },
    {
      id: "rd_blue_gold", group: "道路交通", name: "深蓝金",
      bg: "#101826", paper: "#141E2E", ink: "#F2C14E", muted: "#788CA6", accent: "#F2C14E",
      bldg: "#1D2A3F", bldgStroke: "#293A54", road1: "#F2C14E", road2: "#9FB3CF", road3: "#4A5A73", road4: "#263347",
      water: "#0B253C", green: "#15332E", park: "#1C423B",
      zones: ["#F2C14E", "#FF6B6B", "#9FB3CF", "#56CFE1", "#72EFDD", "#4A5A73"]
    },

    // Group 4: 绿地水系 (Green & Water — 5 Palettes)
    {
      id: "gw_fresh", group: "绿地水系", name: "清新绿蓝",
      bg: "#FFFFFF", paper: "#FFFFFF", ink: "#1E2E22", muted: "#7C8F80", accent: "#E06D3B",
      bldg: "#ECEEEB", bldgStroke: "#D8DDD6", road1: "#6A786E", road2: "#9CA89F", road3: "#CFD6D0", road4: "#E8ECE8",
      water: "#8CC0DF", green: "#A8C99A", park: "#6E9A62",
      zones: ["#4E7A48", "#6E9A62", "#A8C99A", "#8CC0DF", "#E06D3B", "#D9C58B"]
    },
    {
      id: "gw_olive", group: "绿地水系", name: "橄榄暖石",
      bg: "#F6F4EE", paper: "#FAF8F3", ink: "#2C3022", muted: "#848A72", accent: "#B8522E",
      bldg: "#E6E3DA", bldgStroke: "#D2CEC2", road1: "#6B7444", road2: "#9BA17E", road3: "#CBCDB8", road4: "#E4E4D8",
      water: "#95BDC6", green: "#C9CC9A", park: "#8F9A5E",
      zones: ["#6B7444", "#8F9A5E", "#C9CC9A", "#95BDC6", "#B8522E", "#D4A85C"]
    },
    {
      id: "gw_night_green", group: "绿地水系", name: "夜绿生态",
      bg: "#0E1311", paper: "#131A17", ink: "#DFF0E6", muted: "#6E8779", accent: "#F2A65A",
      bldg: "#1A2420", bldgStroke: "#26332D", road1: "#4D6B5B", road2: "#344A3E", road3: "#23332A", road4: "#19241E",
      water: "#1C4563", green: "#1F4430", park: "#2E6B47",
      zones: ["#3FA368", "#2E6B47", "#74C69D", "#3A86B8", "#F2A65A", "#8E9AAF"]
    },
    {
      id: "gw_mist_sage", group: "绿地水系", name: "雾蓝绿",
      bg: "#F3F6F8", paper: "#FFFFFF", ink: "#1E3033", muted: "#758D91", accent: "#D96B43",
      bldg: "#E2E8EB", bldgStroke: "#CCD6DB", road1: "#5C7880", road2: "#8FA6AD", road3: "#C4D2D6", road4: "#E2EAEB",
      water: "#7FA6C9", green: "#B5D0C4", park: "#6F9C8C",
      zones: ["#3F6E60", "#6F9C8C", "#B5D0C4", "#7FA6C9", "#D96B43", "#C9B178"]
    },
    {
      id: "gw_deep_sea", group: "绿地水系", name: "深海翡翠",
      bg: "#101826", paper: "#141E30", ink: "#E6F2EE", muted: "#738B9E", accent: "#F4A261",
      bldg: "#1B273B", bldgStroke: "#273752", road1: "#52718C", road2: "#364E66", road3: "#24364A", road4: "#1A2838",
      water: "#1D4E89", green: "#1F4A3A", park: "#2F7A55",
      zones: ["#2F7A55", "#52B788", "#1D4E89", "#4EA8DE", "#F4A261", "#E76F51"]
    }
  ];

  const FONTS = {
    sans: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    swiss: '"Helvetica Neue", "Arial", "PingFang SC", sans-serif',
    serif: '"Georgia", "Songti SC", "SimSun", "Noto Serif SC", serif',
    mono: '"JetBrains Mono", "Consolas", "PingFang SC", monospace'
  };

  NS.PALETTES = PALETTES;
  NS.FONTS = FONTS;
  NS.getPalette = function (id) {
    return PALETTES.find(p => p.id === id) || PALETTES[0];
  };
})(window.LandNap);
