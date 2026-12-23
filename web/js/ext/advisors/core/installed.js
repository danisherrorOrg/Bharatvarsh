// Installed power capacity by state and fuel, MW, on 31 August 2026: Central Electricity Authority, "Installed capacity (in MW)
// of power utilities in the states/UTs, including allocated shares in joint & central sector utilities",
// https://cea.nic.in/wp-content/uploads/installed/2026/08/IC_Aug_2026.pdf (the state, private and central rows of each state, summed).
// So a state's figure is the capacity it can draw on: a central plant counts in the states it is allotted to, not only where it
// stands. Not in any state: 14,463 MW that is unallotted or belongs to the DVC and NLC. The CEA gives Jammu and Kashmir with Ladakh
// as one, and wind, solar, biomass and small hydro as one. Rows and columns add up to its all-India 554,544 MW.
export const FUELS = [
  { key: "coal", type: "coal_plant", label: "Coal and lignite" }, { key: "gas", type: "gas_plant", label: "Gas and diesel" },
  { key: "nuclear", type: "nuclear", label: "Nuclear" }, { key: "hydro", type: "hydro", label: "Large hydro" },
  { key: "renewable", type: "solar", also: "wind", label: "Solar, wind and other renewables" },
];
export const AS_ON = "31 Aug 2026";
/** The CEA as a source, shaped like a row of sources.json: its figures are kept here, not in a file of the pipeline. */
export const CEA = { id: "cea_installed", title: "Installed capacity by state and fuel, with shares in central and joint plants", publisher: "Central Electricity Authority", vintage: "31 August 2026",
  homepage: "https://cea.nic.in/wp-content/uploads/installed/2026/08/IC_Aug_2026.pdf" };
/** All of India in the same report, MW (its last page): more than the states added up, by what is in no state's share. */
export const INDIA = { parts: { coal: 230778, gas: 19432, nuclear: 8780, hydro: 52065, renewable: 243490 }, total: 554544 };
// state → [coal, gas, nuclear, hydro, renewable]
const MW = {
  DL: [3664, 1917, 153, 1178, 551], HR: [8683, 582, 123, 2441, 3304], HP: [145, 0, 42, 3947, 1409], JK: [577, 129, 95, 2346, 449],
  PB: [8250, 150, 229, 3827, 2426], RJ: [13703, 772, 807, 2204, 50306], UP: [25728, 1030, 370, 3675, 8918], UK: [654, 734, 48, 2364, 1351],
  CH: [45, 15, 10, 106, 79], GA: [492, 20, 42, 6, 100], GJ: [17976, 5101, 1035, 1037, 51845], MP: [15501, 332, 492, 3276, 10562],
  CG: [12702, 0, 136, 352, 2540], MH: [24594, 3125, 1069, 3423, 30231], DH: [587, 110, 29, 0, 147], AP: [12911, 1102, 127, 3354, 13627],
  TS: [13998, 439, 149, 2480, 5625], KA: [10420, 370, 698, 3632, 24185], KL: [2550, 456, 362, 2008, 2977], TN: [15772, 725, 1448, 2203, 27899],
  PY: [253, 32, 86, 0, 93], BR: [8635, 0, 0, 73, 788], JH: [4101, 0, 0, 177, 370], WB: [9529, 0, 0, 1483, 814], OD: [5972, 0, 0, 2179, 1452],
  SK: [119, 0, 0, 643, 63], AS: [696, 727, 0, 634, 897], AR: [37, 47, 0, 713, 158], ML: [52, 110, 0, 442, 73], TR: [112, 487, 0, 93, 64],
  MN: [47, 118, 0, 109, 23], NL: [32, 74, 0, 81, 39], MZ: [31, 60, 0, 112, 80], AN: [0, 93, 0, 0, 38], LD: [0, 27, 0, 0, 9],
};
/** The capacity of a state: {parts: {coal, gas, …}, total, withLadakh} in MW, or null. Ladakh has no figure of its own. */
export function installedIn(abbr) {
  const v = MW[abbr];
  return v ? { parts: Object.fromEntries(FUELS.map((f, i) => [f.key, v[i]])), total: v.reduce((a, b) => a + b, 0), withLadakh: abbr === "JK" } : null;
}
