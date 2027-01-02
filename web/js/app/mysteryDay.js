// How today's mystery district went in this browser (ext/explore/mystery.js keeps it), for the welcome card, the Play menu and the chip.
import { pick } from "../i18n/index.js";
import { dayInIndia, studyLog } from "./studyLog.js";

export const MYSTERY_STORE = "bharatvarsh.mystery", TRIES = 6;

/** {over, won, n: guesses made, days: days in a row, text: in words, "" when not begun}. raw: the stored record, else it is read. */
export function mysteryToday(raw, day = dayInIndia()) {
  let d = null, days = 0;
  try { d = JSON.parse(raw ?? localStorage.getItem(MYSTERY_STORE) ?? "null"); } catch { /* blocked or broken: as if not played */ }
  try { days = studyLog.stats().days || 0; } catch { /* the same */ }
  const now = d?.day === day, n = now && Array.isArray(d.codes) ? d.codes.length : 0, over = Boolean(now && d.over), won = over && Boolean(d.won);
  return { over, won, n, days, text: won ? pick(`✓ Solved today, ${n} of ${TRIES}`, `✓ आज हल किया, ${TRIES} में ${n}`) : over ? pick("Played today", "आज खेल चुके") : n ? pick(`${n} of ${TRIES} guesses`, `${TRIES} में ${n} कोशिशें`) : "" };
}
