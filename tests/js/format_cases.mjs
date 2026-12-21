// Prints [[function, input, output], ...] for tests/test_format_js.py.
import { compact, money, popShort, setUsdShown, USD_RATE } from "../../web/js/format.js";
import * as cityView from "../../web/js/ext/cityView/fmt.js";

const moneyUsd = (x) => {
  USD_RATE.inr = 92.35;
  setUsdShown(true);
  try { return money(x); } finally { setUsdShown(false); }
};
const fns = { compact, money, moneyUsd, popShort, cityCompact: cityView.compact, cityMoney: cityView.money };
const inputs = JSON.parse(process.argv[2]);
console.log(JSON.stringify(inputs.map(([f, x]) => [f, x, fns[f](x)])));
