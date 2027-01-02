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
const outcomes = {
  ok: 0,
  invalid: 0,
  denied: 0,
  rate: 0,
  quota: 0,
  local_limit: 0,
  server: 0,
  cancelled: 0,
};
const latency = { lt1s: 0, lt5s: 0, lt15s: 0, gte15s: 0 };
let reports = 0;
if (process.argv[2] === "--daily") {
  const day = process.argv[3];
  const url = process.env.SHOPPER_STATS_REST_URL;
  const token = process.env.SHOPPER_STATS_REST_TOKEN;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/.test(url) ||
    !token
  )
    throw Error("Missing date or stats configuration");
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(["HGETALL", "shopper:v1:" + day]),
  });
  const { result } = await response.json();
  if (
    !response.ok ||
    !Array.isArray(result) ||
    !result.length ||
    result.length % 2
  )
    throw Error("Daily totals unavailable");
  reports = null;
  for (let i = 0; i < result.length; i += 2) {
    const key = result[i],
      value = Number(result[i + 1]);
    if (!Number.isSafeInteger(value) || value < 0)
      throw Error("Invalid daily count");
    if (Object.hasOwn(counts, key)) counts[key] = value;
    else if (key.startsWith("api_")) {
      const field = key.slice(4);
      for (const group of [outcomes, latency])
        if (Object.hasOwn(group, field)) group[field] = value;
    }
  }
} else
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
    const read = text.match(
      /(?:^|\s)shopper_read_v1 ([a-z_]+),([a-z0-9]+)\s*$/,
    );
    if (
      read &&
      Object.hasOwn(outcomes, read[1]) &&
      Object.hasOwn(latency, read[2])
    ) {
      outcomes[read[1]]++;
      latency[read[2]]++;
      continue;
    }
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
const requests = Object.values(outcomes).reduce((a, b) => a + b, 0);
const alerts = [];
if (outcomes.quota) alerts.push("spotify_quota");
if (outcomes.rate) alerts.push("spotify_rate_limit");
if (outcomes.server) alerts.push("server_error");
if (latency.gte15s) alerts.push("slow_request");
if (process.argv.includes("--check"))
  process.exitCode = alerts.length ? 1 : requests ? 0 : 2;
console.log(
  JSON.stringify(
    {
      reports,
      api: {
        requests,
        outcomes,
        latency,
        alerts,
        successPercent: ratio(outcomes.ok, requests),
        spotify429Percent: ratio(outcomes.rate + outcomes.quota, requests),
        serverErrorPercent: ratio(outcomes.server, requests),
      },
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
