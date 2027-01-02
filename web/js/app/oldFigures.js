// Figures of the last census's count of homes (2010) read as today's: electricity, taps and latrines have reached many homes since. What says so, in one place.
import { pick } from "../i18n/index.js";

export const OLD_HOMES = (lens) => lens?.source === "census2011_hl";
export const oldText = (year = "2010") => pick(`As it was in ${year}; much has changed since.`, `यह ${year} की स्थिति है; तब से बहुत कुछ बदला है।`);
/** For a list of rows with a `year` or texts: the same sentence, or "" when none is of 2010. */
export const oldNote = (rows) => (rows.some((r) => r.year === "2010") ? `<p class="muted">${pick("The figures of 2010 are as it was then; much has changed since. The census has no newer ones.", "2010 के आंकड़े तब की स्थिति हैं; तब से बहुत कुछ बदला है। जनगणना के नए आंकड़े नहीं हैं।")}</p>` : "");
