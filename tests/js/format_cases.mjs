// Prints [[function, input, output], ...] for tests/test_format_js.py.
import { compact, money, popShort } from "../../web/js/format.js";
import * as cityView from "../../web/js/ext/cityView/fmt.js";

const fns = { compact, money, popShort, cityCompact: cityView.compact, cityMoney: cityView.money };
const inputs = JSON.parse(process.argv[2]);
console.log(JSON.stringify(inputs.map(([f, x]) => [f, x, fns[f](x)])));
