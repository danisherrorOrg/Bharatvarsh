// The "Live now" lenses: the weather and air of the cities now, fetched by ext/live from Open-Meteo while the map is
// open. Nothing of it is in web/data (docs/DATA_CONTRACTS.md "Live data"). The lens dock learns its lenses once, so
// they are declared here, before it is made, with every value null; ext/live fills them in place.

export const LIVE_GROUP = { id: "live", name: "Live now" };

// India's National AQI categories (CPCB), green to maroon. `health` is CPCB's own wording of the likely health impacts:
// https://static.pib.gov.in/WriteReadData/userfiles/NAAQS.pdf
export const AQI_CATEGORIES = [
  { id: "good", name: "Good", color: "#2e9a47", range: "0–50", health: "Minimal impact." },
  { id: "satisfactory", name: "Satisfactory", color: "#9ccc3c", range: "51–100", health: "May cause minor breathing discomfort to sensitive people." },
  { id: "moderate", name: "Moderately polluted", color: "#f2d02e", range: "101–200",
    health: "May cause breathing discomfort to people with lung disease such as asthma, and discomfort to people with heart disease, children and older adults." },
  { id: "poor", name: "Poor", color: "#f08c24", range: "201–300",
    health: "May cause breathing discomfort to people on prolonged exposure, and discomfort to people with heart disease." },
  { id: "very_poor", name: "Very poor", color: "#d9301e", range: "301–400",
    health: "May cause respiratory illness to the people on prolonged exposure. Effect may be more pronounced in people with lung and heart diseases." },
  { id: "severe", name: "Severe", color: "#7d1426", range: "401–500",
    health: "May cause respiratory effects even on healthy people and serious health impacts on people with lung/heart diseases. The health impacts may be experienced even during light physical activity." },
];

const WAIT = "Not fetched yet: the map asks Open-Meteo for the cities' values while this lens is on.";
const NEAR = "Only hexes within 50 km of one of the 468 cities are coloured, with that city's value.";

/** The two live lenses, with `size` null values each. */
export function liveLenses(size) {
  return [
    {
      id: "live_temperature", group: LIVE_GROUP.id, name: "Temperature now", icon: "l-temperature", emoji: "🌡️",
      unit: "°C", format: "float", scale: "linear", higher_is: "neutral", domain: [-10, 45],
      ramp: ["#2c3e8f", "#4f8fcf", "#a8d8e0", "#f4e3a0", "#f08a3c", "#b0281e"],
      source: "open_meteo", source_label: "Open-Meteo.com (CC BY 4.0) · weather models, now", live: "weather",
      description: `The air temperature at 2 m in each city now, from Open-Meteo's weather models (not a station
        reading). ${NEAR} A value more than 2 hours old, or a failed request, shows "no data". Open a city for its
        feels-like temperature, humidity, rain and wind. Weather data by Open-Meteo.com (CC BY 4.0).`,
      note: WAIT, values: new Array(size).fill(null),
    },
    {
      id: "live_aqi", group: LIVE_GROUP.id, name: "Air quality now", icon: "l-air", emoji: "🌫️",
      unit: null, format: "category", scale: "linear", higher_is: "lower", domain: [0, AQI_CATEGORIES.length - 1],
      categories: AQI_CATEGORIES.map(({ id, name, color, range, health }) => ({ id, name, color, description: `AQI ${range}. ${health}` })),
      ramp: AQI_CATEGORIES.map((c) => c.color),
      source: "open_meteo", source_label: "Open-Meteo.com, CAMS (CC BY 4.0) · AQI by the CPCB method, now", live: "air",
      description: `India's National Air Quality Index (CPCB method) in each city now, worked out from the CAMS
        air-quality model values that Open-Meteo serves: PM2.5, PM10, NO2 and SO2 averaged over 24 hours, and O3 and CO
        over 8 hours. These are model estimates, about 45 km apart, not CPCB station readings. ${NEAR} A value more
        than 2 hours old, or a failed request, shows "no data". Air data by Open-Meteo.com and CAMS (CC BY 4.0).`,
      note: WAIT, values: new Array(size).fill(null),
    },
  ];
}

/** lenses.json with the live lenses and their group added at the end (once). */
export function withLiveLenses(lensFile, size) {
  if (lensFile.lenses.some((l) => l.group === LIVE_GROUP.id)) return lensFile;
  return {
    ...lensFile,
    groups: [...(lensFile.groups || []), LIVE_GROUP],
    lenses: [...lensFile.lenses, ...liveLenses(size)],
  };
}
