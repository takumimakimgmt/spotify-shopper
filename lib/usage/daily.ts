import { after } from "next/server";
import type { Step } from "./events";

const increment =
  "for i=2,#ARGV do redis.call('HINCRBY',KEYS[1],ARGV[i],1) end; return redis.call('EXPIREAT',KEYS[1],ARGV[1])";
type Result =
  | "ok"
  | "invalid"
  | "rate"
  | "quota"
  | "local_limit"
  | "server"
  | "denied"
  | "cancelled";
type Duration = "lt1s" | "lt5s" | "lt15s" | "gte15s";
type Counter = Step | `api_${Result | Duration}`;

// Opt-in only. Never send a request object or arbitrary user-supplied fields.
export function daily(keys: Counter[]) {
  if (process.env.VERCEL_ENV !== "production") return;
  const url = process.env.SHOPPER_STATS_REST_URL;
  const token = process.env.SHOPPER_STATS_REST_TOKEN;
  if (!url || !token) return;
  const now = Date.now();
  const day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  const expires = Date.parse(day + "T00:00:00+09:00") / 1000 + 30 * 86400;
  try {
    after(async () => {
      try {
        if (!/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/.test(url)) throw Error();
        const response = await fetch(url, {
          method: "POST",
          signal: AbortSignal.timeout(1500),
          redirect: "error",
          cache: "no-store",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify([
            "EVAL",
            increment,
            1,
            "shopper:v1:" + day,
            expires,
            ...keys,
          ]),
        });
        if (!response.ok || (await response.json()).result !== 1) throw Error();
      } catch {
        console.warn("shopper_daily_write_failed");
      }
    });
  } catch {
    console.warn("shopper_daily_schedule_failed");
  }
}

export function recordRead(
  request: Request,
  response: Response | undefined,
  ms: number,
) {
  if (
    request.headers.get("dnt") === "1" ||
    request.headers.get("sec-gpc") === "1"
  )
    return;
  const status = response?.status ?? 500;
  const result: Result = request.signal.aborted
    ? "cancelled"
    : status >= 500
      ? "server"
      : status === 429
        ? response?.headers.get("x-spotify-limit") === "quota"
          ? "quota"
          : response?.headers.has("x-playlist-provider") ||
              !response?.headers.has("x-request-id")
            ? "rate"
            : "local_limit"
        : status === 400
          ? "invalid"
          : status >= 400
            ? "denied"
            : "ok";
  const duration: Duration =
    ms < 1000 ? "lt1s" : ms < 5000 ? "lt5s" : ms < 15000 ? "lt15s" : "gte15s";
  const line = "shopper_read_v1 " + result + "," + duration;
  if (result === "quota" || result === "rate" || result === "server")
    console.warn(line);
  else console.info(line);
  daily([`api_${result}`, `api_${duration}`]);
}
