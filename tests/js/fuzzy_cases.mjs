// Prints fuzzyDistance() for each [query, names] pair in argv[2], for tests/test_fuzzy_js.py.
import { fuzzyDistance } from "../../web/js/app/fuzzy.js";

console.log(JSON.stringify(JSON.parse(process.argv[2]).map(([q, names]) => fuzzyDistance(q, names))));
