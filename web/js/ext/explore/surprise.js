// "Surprise me": a district that stands out, with its card open. Another one each time.
import { surpriseMe } from "../../app/standout.js";

export const setup = (app, { opened }) => ({ open: () => { opened(); return surpriseMe(app); }, close() {}, isOpen: false });
