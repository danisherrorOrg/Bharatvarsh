// The colours and the life of each illustrated city map. old: the houses of the old town; new: those around it. zones: parts of
// the old town with colours of their own (x, y and r as parts of the picture's width and height; share: how many houses there).
const SAND = { walls: ["#e2b98a", "#d9a873", "#cf9660", "#e8c9a0", "#c98a5c"], roof: 0.3 };
const PLAIN = { walls: ["#ead9bd", "#e3ccab", "#efe3cd", "#e9c9a6", "#e6d2b6", "#d9d3c0", "#e8c4ae"], roof: 0.34 };

export const STYLES = {
  jodhpur: {
    land: "#e3c391", rock: "#cf9d6b", lift: 1.75, sky: 0.1, skyTop: "#a9cfe0", skyLow: "#fde9c4", far: [[3, "#e9cfa6", 0.022], [8, "#dfbd8d", 0.012]],
    old: SAND, new: PLAIN, zones: [{ x: 0.27, y: 0.42, r: 0.2, share: 0.88, walls: ["#6d9fd6", "#86b4e3", "#5688c6", "#9cc6ec", "#77aadd", "#4f7fbd"], roof: 0.3 }, { x: 0.36, y: 0.5, r: 0.22, share: 0.4, walls: ["#6d9fd6", "#86b4e3", "#9cc6ec"], roof: 0.3 }],
    wall: "#c98a58", water: "#79b7c9", green: "#c3c888", wood: "#d8b985", road: "#fbf1da",
    trees: 900, treeSize: 14, treeKinds: ["tree", "tree", "tree", "tree", "cactus"], leaves: ["#8a9a4e", "#7c8f49", "#9aa65c", "#6f8544"],
    life: { camel: [7, 62, "open", 420], auto: [22, 34, "road", 230], bus: [5, 62, "road", 700], cow: [9, 38, "open", 350], people: [8, 36, "open", 380], women: [9, 36, "open", 380], rowboat: [2, 40, "water", 200] }, kites: 7,
  },
  jaipur: {
    land: "#e8cfa0", rock: "#b9a777", lift: 1.45, sky: 0.09, skyTop: "#b5d6e2", skyLow: "#fde6cb", far: [[4, "#cfc4a0", 0.03], [9, "#bdb58c", 0.018]],
    old: { walls: ["#e58f7b", "#dd8069", "#ec9f8a", "#d9775f", "#efb09a", "#e3886f"], roof: 0.34 }, new: PLAIN,
    wall: "#cf8a62", water: "#7fb9c6", green: "#c3cc8a", wood: "#cdbf8a", road: "#fdf2dd",
    trees: 950, treeSize: 17, treeKinds: ["tree"], leaves: ["#8a9a4e", "#7c8f49", "#93a556", "#6f8544"],
    life: { elephant: [5, 70, "open", 600], camel: [4, 74, "open", 700], auto: [24, 42, "road", 260], bus: [7, 78, "road", 800], cow: [8, 46, "open", 420], people: [9, 44, "open", 420], women: [10, 44, "open", 420], rowboat: [2, 56, "water", 300] }, kites: 16,
  },
  udaipur: {
    land: "#dccf9f", rock: "#a9ab72", lift: 1.5, sky: 0.1, skyTop: "#a7cfe4", skyLow: "#fdeccf", far: [[6, "#b7bd96", 0.05], [2, "#a2ad80", 0.032]],
    old: { walls: ["#f8f1e2", "#f3e6cd", "#fbf6ea", "#eedfc2", "#f1e9da", "#e9d4b0"], roof: 0.2 }, new: { walls: ["#eadcc0", "#e6d3b2", "#efe4cf", "#dfcfae", "#e8d6c2"], roof: 0.3 },
    wall: "#d9bf92", gate: "#efe0c0", water: "#6fb3cb", green: "#b7c682", wood: "#b3b578", road: "#fbf2de",
    trees: 1050, treeSize: 13, treeKinds: ["tree", "tree", "tree", "tree", "palm"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { shikara: [9, 58, "water", 330], rowboat: [6, 42, "water", 300], auto: [14, 30, "road", 220], cow: [6, 34, "open", 300], people: [5, 32, "open", 300], women: [7, 32, "open", 300], elephant: [2, 50, "open", 800] }, kites: 4,
  },
  varanasi: {
    land: "#e5cd9b", rock: "#d0ae79", lift: 1.5, sky: 0.08, skyTop: "#f3c79a", skyLow: "#fdeccb", far: [[5, "#e2c79a", 0.01]],
    old: { walls: ["#e6ae74", "#dc9860", "#efc38f", "#d3895a", "#f0d2a4", "#e2a184", "#cfae8a"], roof: 0.3 }, new: PLAIN,
    water: "#86bcc4", shore: "#ecdcb4", green: "#b9c784", wood: "#cfc08c", road: "#fbf0d9", ghats: "#dfc08e",
    trees: 1000, treeSize: 17, treeKinds: ["tree", "tree", "tree", "palm"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { rowboat: [26, 62, "water", 190], sail: [4, 84, "water", 600], shikara: [8, 74, "water", 380], cow: [14, 46, "open", 330], auto: [16, 40, "road", 260], people: [9, 44, "open", 420], women: [12, 44, "open", 420] }, kites: 14,
  },
  amritsar: {
    land: "#e4d19c", rock: "#d3b67d", lift: 1.3, sky: 0.09, skyTop: "#aed3e3", skyLow: "#fdf0cf", far: [[7, "#c9cf98", 0.006]],
    old: { walls: ["#cf7f5a", "#c46f4b", "#dc9670", "#e7b98f", "#b9623f", "#e9cda4"], roof: 0.34 }, new: PLAIN,
    wall: "#c0694a", water: "#62adc3", green: "#b4c67c", wood: "#c7c088", road: "#fdf3dc",
    trees: 1100, treeSize: 12, treeKinds: ["tree"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { auto: [22, 28, "road", 190], bus: [5, 50, "road", 600], cow: [7, 32, "open", 300], people: [9, 30, "open", 280], women: [9, 30, "open", 280] }, kites: 18,
  },
  hyderabad: {
    land: "#e3cb9d", rock: "#c9aa7b", lift: 1.6, sky: 0.1, skyTop: "#b1d4df", skyLow: "#fde8c8", far: [[11, "#cdb98f", 0.018], [3, "#bfae86", 0.01]],
    old: { walls: ["#e9d6ae", "#dfc392", "#f0e3c6", "#d6b27e", "#c9cfb4", "#e6bfa0", "#bcd0cb"], roof: 0.3 }, new: PLAIN,
    water: "#8bb7b4", green: "#b9c87f", wood: "#cdbf8a", road: "#fcf1da",
    trees: 900, treeSize: 12, treeKinds: ["tree", "tree", "tree", "palm"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { auto: [30, 30, "road", 190], bus: [8, 54, "road", 500], cow: [4, 32, "open", 400], people: [9, 32, "open", 280], women: [9, 32, "open", 280] }, kites: 12,
  },
  madurai: {
    land: "#dfcd97", rock: "#c9b27c", lift: 1.4, sky: 0.09, skyTop: "#a5d1df", skyLow: "#fdeecb", far: [[2, "#a9b98d", 0.026], [8, "#bac394", 0.012]],
    old: { walls: ["#f0d59a", "#e9b98a", "#f4e4c1", "#cfe0cf", "#f1c3b0", "#e6cf8f", "#c9d9e2"], roof: 0.3 }, new: { ...PLAIN, tiled: 0.35, tiles: ["#c5694a", "#b95c40", "#cf7a56"] },
    water: "#7db8bd", shore: "#eedcae", green: "#aac374", wood: "#bcc07f", road: "#fbf0d6",
    trees: 1250, treeSize: 15, treeKinds: ["tree", "palm", "palm"], leaves: ["#6f9a4e", "#5f8d47", "#86a95a", "#558344"],
    life: { elephant: [4, 62, "open", 600], auto: [26, 36, "road", 230], bus: [9, 64, "road", 560], cow: [10, 40, "open", 360], people: [8, 38, "open", 360], women: [14, 38, "open", 340] }, kites: 0,
  },
  kochi: {
    land: "#cfd09a", rock: "#c3bd85", lift: 1.2, sky: 0.09, skyTop: "#9fd0de", skyLow: "#fdf0d2", far: [[4, "#9dbb8c", 0.008]],
    old: { walls: ["#f8f1e0", "#f3dcaa", "#f0c9a0", "#e9e4d2", "#f6e6bd", "#cfe0d6"], roof: 0.3, tiled: 0.86, tiles: ["#c5593b", "#b84f34", "#cf6a45", "#a94a32"] }, new: { walls: ["#f3ead4", "#eee0c0", "#e6e2d0", "#f0d9b8"], roof: 0.3, tiled: 0.6, tiles: ["#c5694a", "#b95c40", "#cf7a56"] },
    water: "#6cb5c0", shore: "#f0e4bd", green: "#a5c472", wood: "#a9bd76", road: "#fbf3dc",
    trees: 1500, treeSize: 15, treeKinds: ["palm", "palm", "palm", "tree"], leaves: ["#5f9a4e", "#4f8d47", "#76a95a", "#458344"],
    life: { ship: [5, 230, "water", 900], sail: [7, 76, "water", 500], shikara: [6, 70, "water", 500], rowboat: [14, 50, "water", 340], auto: [16, 36, "road", 260], bus: [4, 64, "road", 800], people: [7, 36, "open", 360], women: [8, 36, "open", 360] }, kites: 0,
  },
  delhi: {
    land: "#e0cc9c", rock: "#d5c08e", lift: 1.5, sky: 0.08, skyTop: "#b3d2de", skyLow: "#fde8cb", far: [[6, "#cfc79c", 0.006]],
    old: { walls: ["#e2b088", "#d9997a", "#ecc99a", "#cf8a6c", "#f0dcb4", "#d8bfa0"], roof: 0.32 }, new: { walls: ["#f3ead6", "#ece0c8", "#f7f0e0", "#e6d6ba", "#e9cfb2"], roof: 0.34 },
    wall: "#c08a62", gate: "#cfa678", water: "#86b9bd", green: "#adc47a", wood: "#b7c184", road: "#fbf2dd",
    trees: 1700, treeSize: 17, treeKinds: ["tree"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { auto: [34, 40, "road", 250], bus: [16, 70, "road", 560], cow: [6, 44, "open", 420], people: [12, 42, "open", 400], women: [12, 42, "open", 400], rowboat: [3, 52, "water", 300] }, kites: 20,
  },
  agra: {
    land: "#e2cd98", rock: "#d6c08b", lift: 1.6, sky: 0.09, skyTop: "#b1d3e0", skyLow: "#fde6cb", far: [[8, "#cdc899", 0.006]],
    old: { walls: ["#dd9c76", "#d08763", "#e9ba8c", "#c97b5a", "#efd3a4", "#d9ae8a"], roof: 0.32 }, new: PLAIN,
    wall: "#b8503c", water: "#7fb9c0", shore: "#eddcb0", green: "#aec67a", wood: "#b9c283", road: "#fbf1da",
    trees: 1500, treeSize: 16, treeKinds: ["tree", "tree", "tree", "palm"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { camel: [4, 62, "open", 600], auto: [24, 38, "road", 250], bus: [8, 66, "road", 640], cow: [10, 42, "open", 360], people: [10, 40, "open", 360], women: [10, 40, "open", 360], rowboat: [8, 50, "water", 340] }, kites: 14,
  },
  mumbai: {
    land: "#dccfa2", rock: "#cdc192", lift: 1.3, sky: 0.09, skyTop: "#9fcbdc", skyLow: "#fdeed3", far: [[5, "#a9bfae", 0.012]],
    old: { walls: ["#f0dcb4", "#e6c49a", "#d9e0cc", "#efc9b0", "#f6ecd2", "#cfd9d6"], roof: 0.3, tiled: 0.45, tiles: ["#b9583f", "#a94a36", "#c56a4c"] }, new: { walls: ["#f3ecdc", "#e3dccb", "#d5dfe0", "#f0dcc4", "#e6d2c0", "#cfd9dc"], roof: 0.34 },
    water: "#6bb1c0", shore: "#ecdfb8", green: "#a5c472", wood: "#adbd78", road: "#fbf3e0",
    trees: 1100, treeSize: 15, treeKinds: ["tree", "palm", "palm"], leaves: ["#6f9a4e", "#5f8d47", "#86a95a", "#558344"],
    life: { ship: [5, 240, "water", 900], sail: [12, 80, "water", 480], rowboat: [10, 52, "water", 360], cab: [26, 40, "road", 240], bus: [14, 70, "road", 480], people: [10, 38, "open", 300], women: [10, 38, "open", 300] }, kites: 6,
  },
  kolkata: {
    land: "#d9cd98", rock: "#ccc08b", lift: 1.3, sky: 0.09, skyTop: "#a9cfdc", skyLow: "#fdebcb", far: [[9, "#b3c194", 0.006]],
    old: { walls: ["#e9bf8c", "#dd9f7c", "#f2dca6", "#cf8568", "#cfd9c2", "#f0c9a6", "#e6e0c6"], roof: 0.3 }, new: PLAIN,
    water: "#8fb8b0", shore: "#e6d8ac", green: "#a9c672", wood: "#b0bf7a", road: "#fbf2dc",
    trees: 1300, treeSize: 16, treeKinds: ["tree", "tree", "palm"], leaves: ["#6f9a4e", "#5f8d47", "#86a95a", "#558344"],
    life: { tram: [9, 92, "road", 620], taxi: [26, 40, "road", 240], bus: [11, 68, "road", 560], shikara: [7, 72, "water", 420], rowboat: [9, 52, "water", 340], sail: [3, 84, "water", 600], people: [11, 40, "open", 340], women: [12, 40, "open", 340], cow: [4, 42, "open", 500] }, kites: 12,
  },
  lucknow: {
    land: "#e0ce9a", rock: "#d3c08c", lift: 1.5, sky: 0.09, skyTop: "#b3d3df", skyLow: "#fde6c8", far: [[7, "#c6c898", 0.006]],
    old: { walls: ["#efdcae", "#e6c48e", "#f4e8c8", "#dcae7c", "#e9cfa6", "#d9c7a0"], roof: 0.32 }, new: PLAIN,
    water: "#84b8b6", shore: "#e8dab0", green: "#abc678", wood: "#b6c182", road: "#fbf1da",
    trees: 1500, treeSize: 16, treeKinds: ["tree"], leaves: ["#7f9a4e", "#6d8d47", "#92a95a", "#5f8344"],
    life: { auto: [32, 40, "road", 240], bus: [11, 68, "road", 580], cow: [8, 44, "open", 380], people: [11, 42, "open", 360], women: [12, 42, "open", 360], rowboat: [6, 52, "water", 340] }, kites: 26,
  },
  mysuru: {
    land: "#d3cb94", rock: "#b9bb7f", lift: 1.7, sky: 0.08, skyTop: "#a4cfdf", skyLow: "#fdeecf", far: [[4, "#a9bb90", 0.02], [9, "#b6c398", 0.01]],
    old: { walls: ["#f4e4bd", "#efcf9c", "#f8f0dc", "#e9b996", "#dfe3c8", "#f0d9c0"], roof: 0.3, tiled: 0.4, tiles: ["#c5694a", "#b95c40", "#cf7a56"] }, new: { ...PLAIN, tiled: 0.4, tiles: ["#c5694a", "#b95c40", "#cf7a56"] },
    water: "#78b6be", shore: "#e6dcae", green: "#a3c26e", wood: "#a5b46e", road: "#fbf1d8",
    trees: 2000, treeSize: 18, treeKinds: ["tree", "tree", "palm"], leaves: ["#6f9a4e", "#5f8d47", "#86a95a", "#558344"],
    life: { elephant: [6, 76, "open", 560], auto: [28, 44, "road", 270], bus: [10, 76, "road", 680], cow: [9, 48, "open", 420], people: [10, 46, "open", 420], women: [13, 46, "open", 400], rowboat: [3, 56, "water", 300] }, kites: 0,
  },
  jaisalmer: {
    land: "#ecd199", rock: "#e4c285", lift: 1.7, sky: 0.1, skyTop: "#a9cfe0", skyLow: "#fdeac0", far: [[5, "#ecd29c", 0.02], [8, "#e0bd80", 0.011]],
    old: { walls: ["#e3b56c", "#dba75c", "#ebc583", "#d09a50", "#f0d096", "#d8ab68"], roof: 0.32 }, new: { walls: ["#ecc98a", "#e6bd7a", "#f2d8a4", "#dcb272"], roof: 0.34 },
    wall: "#d9a85c", water: "#6fb3bd", green: "#cbcb88", wood: "#dcc48a", road: "#fdf3da",
    trees: 330, treeSize: 9, treeKinds: ["tree", "tree", "cactus"], leaves: ["#8a9a4e", "#7c8f49", "#9aa65c", "#6f8544"],
    life: { camel: [15, 34, "open", 190], auto: [9, 18, "road", 170], cow: [6, 20, "open", 200], people: [8, 20, "open", 180], women: [8, 20, "open", 180] }, kites: 5,
  },
  puducherry: {
    land: "#dccf9c", rock: "#d0c38f", lift: 1.3, sky: 0.09, skyTop: "#9fd0de", skyLow: "#fdeed0", far: [[4, "#a8bf90", 0.01]],
    old: { walls: ["#f3c969", "#f7dc94", "#fbf4e4", "#f0b98a", "#f4d27c", "#e9e4d2", "#efc4b4"], roof: 0.34, tiled: 0.42, tiles: ["#c5593b", "#b84f34", "#cf6a45"] }, new: { ...PLAIN, tiled: 0.2, tiles: ["#c5694a", "#b95c40"] },
    water: "#5fb0c2", shore: "#f2e2b4", green: "#a7c472", wood: "#afbf7a", road: "#fbf2da",
    trees: 1000, treeSize: 10, treeKinds: ["palm", "palm", "tree"], leaves: ["#6f9a4e", "#5f8d47", "#86a95a", "#558344"],
    life: { sail: [8, 58, "water", 330], rowboat: [9, 36, "water", 260], auto: [16, 23, "road", 160], bus: [4, 40, "road", 500], cow: [5, 25, "open", 260], people: [9, 24, "open", 200], women: [10, 24, "open", 200] }, kites: 4,
  },
};
