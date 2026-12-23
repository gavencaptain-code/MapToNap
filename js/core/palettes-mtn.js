window.LandNap = window.LandNap || {};

(function (NS) {
  // 100% Authentic MapToNap Category-Specific Palettes (25 Official Curated HEX Sets)
  // Each palette includes exact dual-split swatch colors [swatchA, swatchB] for the signature circular palette dots!
  const PALETTE_GROUPS = {
    roads: [
      {
        id: "rd_classic", name: "经典黑灰", swatch: ["#FFFFFF", "#111111"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#141413", muted: "#8A8A86", accent: "#E8413A",
        bldg: "#F1F1EE", water: "#DCE9F2", green: "#EFF3EE",
        r1: "#111111", r2: "#52524F", r3: "#A8A8A4", r4: "#D4D4D0"
      },
      {
        id: "rd_navy", name: "海军蓝", swatch: ["#F4F7FB", "#1F3B5C"],
        paper: "#FFFFFF", bg: "#F7F9FC", ink: "#1F3B5C", muted: "#7E90A6", accent: "#E07A2F",
        bldg: "#E9EFF6", water: "#CBE0F2", green: "#E4EFE9",
        r1: "#1F3B5C", r2: "#4C6C8E", r3: "#9FB2C6", r4: "#D2DDE8"
      },
      {
        id: "rd_night", name: "反白夜色", swatch: ["#111316", "#F2F2EE"],
        paper: "#121417", bg: "#121417", ink: "#F2F2EE", muted: "#7A808A", accent: "#FF5A4E",
        bldg: "#1D2026", water: "#162A3A", green: "#182921",
        r1: "#FFFFFF", r2: "#A0A6B0", r3: "#545B66", r4: "#323740"
      },
      {
        id: "rd_vermilion", name: "红色主干", swatch: ["#FFFFFF", "#E8413A"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#1A1A1A", muted: "#888884", accent: "#E8413A",
        bldg: "#F2F2EF", water: "#DDEAF2", green: "#EDF3ED",
        r1: "#E8413A", r2: "#2B2B2A", r3: "#A6A6A2", r4: "#DCDCD8"
      },
      {
        id: "rd_coffee", name: "咖啡暖棕", swatch: ["#F4EFE6", "#5A3E26"],
        paper: "#FAF7F2", bg: "#F5F0E8", ink: "#3A2C1C", muted: "#96836E", accent: "#C0573A",
        bldg: "#EAE2D5", water: "#C6D7DC", green: "#E2E8D8",
        r1: "#5A3E26", r2: "#8C6A48", r3: "#C0AE96", r4: "#DED3C3"
      },
      {
        id: "rd_forest", name: "墨绿森林", swatch: ["#F2F6F3", "#1F5C46"],
        paper: "#FFFFFF", bg: "#F4F8F5", ink: "#194535", muted: "#789487", accent: "#E07A2F",
        bldg: "#E6EFE9", water: "#C4DEE6", green: "#D7E8DC",
        r1: "#1F5C46", r2: "#4E8A72", r3: "#9EBBAE", r4: "#D4E3DB"
      },
      {
        id: "rd_bluegold", name: "深蓝金", swatch: ["#101826", "#F2C14E"],
        paper: "#101826", bg: "#101826", ink: "#F2C14E", muted: "#7D90AA", accent: "#FF6B6B",
        bldg: "#1A2538", water: "#0B243B", green: "#142E2A",
        r1: "#F2C14E", r2: "#9FB3CF", r3: "#4B5D78", r4: "#28354A"
      }
    ],

    figure_ground: [
      {
        id: "fg_bw", name: "经典黑白", swatch: ["#FFFFFF", "#111111"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#111111", muted: "#8A8A86", accent: "#E8413A",
        bldg: "#141414", water: "#E4EDF2", green: "#F2F5F1", road: "#EAEAE6"
      },
      {
        id: "fg_night", name: "反白夜色", swatch: ["#111111", "#F2F2EE"],
        paper: "#121316", bg: "#121316", ink: "#F2F2EE", muted: "#7E8084", accent: "#FF5A4E",
        bldg: "#F2F2EE", water: "#1A2834", green: "#18241E", road: "#22252B"
      },
      {
        id: "fg_kraft", name: "牛皮纸", swatch: ["#F4EFE6", "#3A2C1C"],
        paper: "#F8F4EC", bg: "#F4EFE6", ink: "#3A2C1C", muted: "#9E8D78", accent: "#C0573A",
        bldg: "#3A2C1C", water: "#C7D5D9", green: "#E1E6D6", road: "#E7DFD2"
      },
      {
        id: "fg_navy", name: "海军蓝", swatch: ["#F3F6FA", "#1F3B5C"],
        paper: "#FFFFFF", bg: "#F4F7FB", ink: "#1F3B5C", muted: "#8596AA", accent: "#E07A2F",
        bldg: "#1F3B5C", water: "#CBE0F0", green: "#E2EEE8", road: "#E3EAF2"
      },
      {
        id: "fg_vermilion", name: "朱红", swatch: ["#FFFFFF", "#E8413A"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#1A1A1A", muted: "#8A8A86", accent: "#1A1A1A",
        bldg: "#E8413A", water: "#E1ECF2", green: "#EFF4EF", road: "#EFEFEC"
      },
      {
        id: "fg_forest", name: "墨绿", swatch: ["#EEF3EE", "#1F5C46"],
        paper: "#F7FAF7", bg: "#EFF4F0", ink: "#1F5C46", muted: "#849A8E", accent: "#E07A2F",
        bldg: "#1F5C46", water: "#C4DCE3", green: "#D8E7DC", road: "#E0EAE2"
      },
      {
        id: "fg_midnight", name: "午夜紫金", swatch: ["#1A1033", "#F2C14E"],
        paper: "#160E2B", bg: "#1A1033", ink: "#F2C14E", muted: "#8E84AA", accent: "#FF6B6B",
        bldg: "#F2C14E", water: "#182D4A", green: "#1D3834", road: "#291E47"
      }
    ],

    landuse: [
      {
        id: "lu_vivid", name: "明快", swatch: ["#F2C86B", "#E8768C"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#1B1E23", muted: "#848A92", accent: "#E8413A",
        water: "#DCEBF5", green: "#DDEEE0", road: "#FFFFFF",
        res: "#F2C86B", com: "#E8768C", pub: "#8C7FD1", off: "#7FB0D9", ind: "#A69378", unk: "#DCDFE4"
      },
      {
        id: "lu_terracotta", name: "赤陶", swatch: ["#E7B27A", "#C8553D"],
        paper: "#FAF8F4", bg: "#F7F5F1", ink: "#2B2623", muted: "#8A7E6B", accent: "#C8553D",
        water: "#C9DCE6", green: "#D8E4DA", road: "#FAF8F4",
        res: "#E7B27A", com: "#C8553D", pub: "#5E7C8A", off: "#9BB5A4", ind: "#8A7E6B", unk: "#DED9D0"
      },
      {
        id: "lu_night", name: "夜景", swatch: ["#E8C46A", "#FF6F7D"],
        paper: "#111316", bg: "#111316", ink: "#F0F2F5", muted: "#7A828E", accent: "#FF6F7D",
        water: "#183044", green: "#1A3228", road: "#16191E",
        res: "#E8C46A", com: "#FF6F7D", pub: "#8E86FF", off: "#6FC3E8", ind: "#9B8D7A", unk: "#2A303A"
      },
      {
        id: "lu_redgrey", name: "红灰极简", swatch: ["#D8D8D4", "#E8413A"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#1A1A1A", muted: "#82827E", accent: "#E8413A",
        water: "#DFE8EE", green: "#E8EEE8", road: "#FFFFFF",
        res: "#D9D9D5", com: "#E8413A", pub: "#4A4A48", off: "#8C8C88", ind: "#B4B4B0", unk: "#EBEBE8"
      },
      {
        id: "lu_mintcoral", name: "薄荷珊瑚", swatch: ["#9CC9B7", "#F0956A"],
        paper: "#FFFFFF", bg: "#F6F9F8", ink: "#1E2D2F", muted: "#7D9194", accent: "#F0956A",
        water: "#CBE3EC", green: "#D5EBDF", road: "#FFFFFF",
        res: "#9CC9B7", com: "#F0956A", pub: "#3E7C8C", off: "#C3B1E1", ind: "#B7AD97", unk: "#DFE6E5"
      },
      {
        id: "lu_mediterranean", name: "地中海", swatch: ["#F4D35E", "#EE6352"],
        paper: "#FFFFFF", bg: "#FBF8F3", ink: "#1E2A38", muted: "#7F8B99", accent: "#EE6352",
        water: "#C4E0F2", green: "#D8EAE6", road: "#FFFFFF",
        res: "#F4D35E", com: "#EE6352", pub: "#3F88C5", off: "#9BC1BC", ind: "#8D6A9F", unk: "#E5E1DA"
      },
      {
        id: "lu_mistblue", name: "雾蓝", swatch: ["#B8C4D6", "#FF7A59"],
        paper: "#FFFFFF", bg: "#F4F6F9", ink: "#1E293B", muted: "#6B7A8F", accent: "#FF7A59",
        water: "#C6DAEE", green: "#D7E6E0", road: "#FFFFFF",
        res: "#B8C4D6", com: "#FF7A59", pub: "#2D4A73", off: "#9C89B8", ind: "#6CA69E", unk: "#DCE2EC"
      }
    ],

    green_water: [
      {
        id: "gw_fresh", name: "清新绿蓝", swatch: ["#9AC892", "#8CC0DF"],
        paper: "#FFFFFF", bg: "#FFFFFF", ink: "#1E2C22", muted: "#829186", accent: "#E8413A",
        bldg: "#EFEFED", road: "#FFFFFF", park: "#A8CFA0", wood: "#6E9A62", water: "#9CC9E3"
      },
      {
        id: "gw_olive", name: "橄榄暖石", swatch: ["#C4C894", "#95BDC6"],
        paper: "#FAF8F3", bg: "#F6F4EE", ink: "#2C3022", muted: "#888D78", accent: "#B8522E",
        bldg: "#E8E5DC", road: "#F6F4EE", park: "#C9CC9A", wood: "#8A9658", water: "#9AC0C9"
      },
      {
        id: "gw_night", name: "夜绿生态", swatch: ["#1F4430", "#1C4563"],
        paper: "#0F1412", bg: "#0F1412", ink: "#DFF0E6", muted: "#6F887B", accent: "#F2A65A",
        bldg: "#1A231F", road: "#141B18", park: "#2D6A46", wood: "#439966", water: "#22557A"
      },
      {
        id: "gw_sage", name: "雾蓝绿", swatch: ["#8FB8A8", "#7FA6C9"],
        paper: "#FFFFFF", bg: "#F5F8F9", ink: "#1E3033", muted: "#758D91", accent: "#D96B43",
        bldg: "#E6ECEE", road: "#FFFFFF", park: "#A9CBC0", wood: "#689686", water: "#8BB2D4"
      },
      {
        id: "gw_deepsea", name: "深海翡翠", swatch: ["#2F7A55", "#1D4E89"],
        paper: "#101826", bg: "#101826", ink: "#E6F2EE", muted: "#758C9E", accent: "#F4A261",
        bldg: "#1A2538", road: "#141D2E", park: "#2F7A55", wood: "#52B788", water: "#245C9E"
      }
    ]
  };

  NS.PALETTE_GROUPS = PALETTE_GROUPS;
  NS.getGroupPalettes = function (groupKey) {
    return PALETTE_GROUPS[groupKey] || PALETTE_GROUPS.roads;
  };
  NS.findPalette = function (groupKey, palId) {
    const list = NS.getGroupPalettes(groupKey);
    return list.find(p => p.id === palId) || list[0];
  };
})(window.LandNap);
