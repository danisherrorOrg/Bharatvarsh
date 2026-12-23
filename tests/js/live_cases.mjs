// Prints what ext/live/model.js makes of fixed inputs, for tests/test_live_js.py.
import {
  subIndex, naqi, airMeans, isFresh, parseWeather, parseAir, answerList, createBudget, chunks, unproject,
  nearestWithin, compass, ago, weatherUrl, forecastUrl, parseForecast, MAX_AGE_MS,
} from "../../web/js/ext/live/model.js";

const projection = JSON.parse(process.argv[2]);
const point = JSON.parse(process.argv[3]);

// 25 hourly values ending at hour T: PM2.5 45 all day, PM10 120, NO2 30, SO2 10, O3 60, CO 1500 μg/m³; the last
// 8 hours of O3 are 120.
const T = 1797919200, H = 3600;
const time = Array.from({ length: 25 }, (_, i) => T - (24 - i) * H);
const flat = (v) => time.map(() => v);
const hourly = {
  time, pm2_5: flat(45), pm10: flat(120), nitrogen_dioxide: flat(30), sulphur_dioxide: flat(10),
  ozone: time.map((_, i) => (i >= 17 ? 120 : 60)), carbon_monoxide: flat(1500),
};
const air = parseAir({ current: { time: T, interval: H, pm2_5: 44, pm10: 119 }, hourly });
const sparse = { ...hourly, pm2_5: time.map((_, i) => (i % 2 ? 45 : null)) }; // 12 of the last 24 hours only

let stored = null;
const budget = createBudget({ get: () => stored, set: (s) => { stored = s; } }, { minute: 10, hour: 15, day: 20 });
const now = 1_800_000_000_000;
const room0 = budget.room(now);
budget.spend(8, now);
const room1 = budget.room(now + 1000);
const room2 = budget.room(now + 61e3); // the minute has passed; the hour has not
const waits = [budget.wait(2, now + 1000), budget.wait(7, now + 1000), budget.wait(8, now + 61e3)]; // fits; in 59 s; the hour is full
budget.pause(now + 120e3);
const paused = budget.room(now + 90e3);
let stored2 = JSON.stringify({ calls: [[now + 3 * 3600e3, 5]], pausedUntil: now + 3 * 3600e3 });
const ahead = createBudget({ get: () => stored2, set: (s) => { stored2 = s; } }, { minute: 10, hour: 15, day: 20 }).room(now);

const cells = [[0, 0], [40, 0], [100, 0], [0, 30]];
const near = nearestWithin(cells.length, (i) => cells[i], (i) => i !== 3, [{ x: 0, y: 0 }, { x: 60, y: 0 }], 50);

console.log(JSON.stringify({
  sub: [subIndex("pm25", 30), subIndex("pm25", 45), subIndex("pm25", 250), subIndex("pm25", 251),
    subIndex("pm10", 100), subIndex("co", 1.5), subIndex("o3", 750), subIndex("pm25", null), subIndex("nh3", 5)],
  two: naqi({ pm25: 45, no2: 30 }),
  noPm: naqi({ no2: 30, so2: 10, o3: 60 }),
  aqi: naqi({ pm25: 45, pm10: 120, no2: 30 }),
  means: airMeans(hourly, T),
  sparse: airMeans(sparse, T).pm25,
  wrongHour: airMeans(hourly, T + H),
  air,
  fresh: [isFresh({ time: now - MAX_AGE_MS }, now), isFresh({ time: now - MAX_AGE_MS - 1 }, now),
    isFresh({ time: now + 10 * 60e3 }, now), isFresh({ time: now + 20 * 60e3 }, now), isFresh(null, now),
    isFresh({ time: null }, now)],
  weather: parseWeather(answerList({ current: { time: 1797920100, interval: 900, temperature_2m: 30.7,
    apparent_temperature: 31.9, relative_humidity_2m: 34, precipitation: 0, wind_speed_10m: 2.3, wind_direction_10m: 252 } }, 1)[0]),
  broken: [parseWeather(null), parseWeather({ current: {} }), parseAir({ error: true, reason: "x" })],
  forecast: [parseForecast({ daily: { time: [1797964200, 1798050600], precipitation_sum: [0, 12.5], precipitation_probability_max: [3, null] } }),
    parseForecast({ daily: { time: [1797964200], precipitation_sum: [null] } }), parseForecast({ error: true })],
  forecastUrl: forecastUrl({ lat: 26.9, lon: 75.8 }),
  list: answerList([{ a: 1 }], 2).map((x) => x && x.a),
  waits,
  budget: [room0, room1, room2, paused, ahead],
  chunks: chunks([1, 2, 3, 4, 5], 2),
  lonlat: unproject(projection, point.x, point.y),
  near: Array.from(near),
  compass: [0, 44, 46, 225, 359, -90, null].map(compass),
  ago: [ago(now - 20e3, now), ago(now - 12 * 60e3, now), ago(now - 65 * 60e3, now), ago(now - 120 * 60e3, now)],
  url: weatherUrl([{ lat: 19.07612, lon: 72.8777 }, { lat: 28.6, lon: 77.2 }]),
}));
