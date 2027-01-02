// Accept plain log lines or newline-delimited JSON with a message field.
import { createInterface } from "node:readline";
const counts = {
  workspace: 0,
  start: 0,
  loaded: 0,
  load_error: 0,
  xml_start: 0,
  xml_done: 0,
  saved: 0,
  beatport: 0,
  bandcamp: 0,
  store_after_load: 0,
};
let reports = 0;
for await (const line of createInterface({ input: process.stdin })) {
  let text = line;
  if (line.trimStart().startsWith("{")) {
    try {
      text = JSON.parse(line).message;
    } catch {
      continue;
    }
  }
  if (typeof text !== "string") continue;
  const match = text.match(/(?:^|\s)shopper_usage_v1 ([a-z_,]+)\s*$/);
  if (!match) continue;
  const keys = match[1].split(",");
  if (
    keys.some((key) => !Object.hasOwn(counts, key)) ||
    new Set(keys).size !== keys.length
  )
    continue;
  for (const key of keys) counts[key]++;
  reports++;
}
const ratio = (n, d) => (d && n <= d ? Math.round((1000 * n) / d) / 10 : null);
console.log(
  JSON.stringify(
    {
      reports,
      counts,
      approximatePercent: {
        startToLoaded: ratio(counts.loaded, counts.start),
        xmlCompletion: ratio(counts.xml_done, counts.xml_start),
        loadedToStore: ratio(counts.store_after_load, counts.loaded),
      },
    },
    null,
    2,
  ),
);
