// @vitest-environment node
import { it, vi, afterEach, expect } from "vitest";
const queue = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after: queue }));
import { daily, recordRead } from "../lib/usage/daily";
import { POST } from "../app/api/usage/route";
function enable() {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("SHOPPER_STATS_REST_URL", "https://mock.upstash.io");
  vi.stubEnv("SHOPPER_STATS_REST_TOKEN", "test-token");
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  queue.mockReset();
});
it("does not write from previews or for privacy preferences", () => {
  enable();
  vi.stubEnv("VERCEL_ENV", "preview");
  daily(["loaded"]);
  enable();
  for (const h of ["dnt", "sec-gpc"]) {
    const request = new Request("https://test.example/api/usage", {
      headers: {
        [h]: "1",
        origin: "https://test.example",
        "x-shopper-steps": "loaded",
      },
    });
    expect(POST(request).status).toBe(204);
    recordRead(request, new Response(), 123);
  }
  expect(queue).not.toHaveBeenCalled();
});
it("increments fixed buckets after responding and expires at JST midnight", async () => {
  enable();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-02T15:00:00Z"));
  const send = vi.fn().mockResolvedValue(Response.json({ result: 1 }));
  vi.stubGlobal("fetch", send);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  recordRead(
    new Request("https://test.example/?url=private"),
    new Response(null, {
      status: 429,
      headers: { "x-spotify-limit": "quota" },
    }),
    5000,
  );
  expect(warn).toHaveBeenCalledWith("shopper_read_v1 quota,lt15s");
  expect(send).not.toHaveBeenCalled();
  await queue.mock.calls[0][0]();
  const body = JSON.parse(send.mock.calls[0][1].body);
  expect(body).toEqual([
    "EVAL",
    expect.any(String),
    1,
    "shopper:v1:2027-01-03",
    Date.parse("2027-02-02T00:00:00+09:00") / 1000,
    "api_quota",
    "api_lt15s",
  ]);
  expect(warn).toHaveBeenCalledTimes(1);
});
it("fails open without logging payloads", async () => {
  enable();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Error("sensitive")));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  daily(["loaded"]);
  await queue.mock.calls[0][0]();
  expect(warn).toHaveBeenCalledExactlyOnceWith("shopper_daily_write_failed");
});
