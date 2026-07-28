/* Test harness for youtube-worker.js. Run with:
     node "Payment System/test-youtube-worker.mjs"
   Requires Node 18+ (needs the built-in fetch/Request/Response). */

import {
  parseDuration,
  formatCompact,
  formatViews,
  formatAgo,
} from "./youtube-worker.js";

let pass = 0,
  fail = 0;
function check(name, ok, detail) {
  if (ok) {
    pass++;
    console.log("  PASS  " + name);
  } else {
    fail++;
    console.log("  FAIL  " + name + (detail ? "  -> " + detail : ""));
  }
}
function eq(name, actual, expected) {
  check(name, actual === expected, "got " + JSON.stringify(actual) + ", want " + JSON.stringify(expected));
}

console.log("\n-- duration parsing --");
eq("PT1H2M3S", parseDuration("PT1H2M3S"), 3723);
eq("PT48S", parseDuration("PT48S"), 48);
eq("PT3M", parseDuration("PT3M"), 180);
eq("PT2M59S", parseDuration("PT2M59S"), 179);
eq("P1DT2H", parseDuration("P1DT2H"), 93600);
eq("garbage", parseDuration("banana"), 0);
eq("empty", parseDuration(""), 0);
eq("undefined", parseDuration(undefined), 0);

console.log("\n-- compact numbers --");
eq("827", formatCompact(827), "827");
eq("4123", formatCompact(4123), "4.1K");
eq("9000 has no .0", formatCompact(9000), "9K");
eq("12000", formatCompact(12000), "12K");
eq("999499 stays K", formatCompact(999499), "999K");
eq("999500 rolls to M", formatCompact(999500), "1M");
eq("1200000", formatCompact(1200000), "1.2M");
eq("invalid", formatCompact("banana"), "");

console.log("\n-- view counts --");
eq("singular", formatViews(1), "1 view");
eq("zero", formatViews(0), "0 views");
eq("827", formatViews(827), "827 views");
eq("4123", formatViews(4123), "4.1K views");
eq("12000", formatViews(12000), "12K views");
eq("invalid", formatViews(undefined), "");

console.log("\n-- relative dates --");
const NOW = Date.parse("2026-07-28T00:00:00Z");
const ago = (iso) => formatAgo(iso, NOW);
eq("3 months", ago("2026-04-28T00:00:00Z"), "3 months ago");
eq("1 month singular", ago("2026-06-27T00:00:00Z"), "1 month ago");
eq("2 weeks", ago("2026-07-14T00:00:00Z"), "2 weeks ago");
eq("1 day singular", ago("2026-07-27T00:00:00Z"), "1 day ago");
eq("1 year singular", ago("2025-07-28T00:00:00Z"), "1 year ago");
eq("seconds old", ago("2026-07-27T23:59:30Z"), "just now");
eq("future clamps", ago("2027-01-01T00:00:00Z"), "just now");
eq("unparseable", ago("not a date"), "");

console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
