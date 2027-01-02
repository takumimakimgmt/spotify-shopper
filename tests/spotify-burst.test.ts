// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { directPlaylist } from "../lib/spotify/direct";
let read: typeof directPlaylist;
const upstream = vi.fn(async (url: string) =>
  Response.json(
    url.includes("accounts.")
      ? { access_token: "mock", expires_in: 3600 }
      : url.includes("/items?")
        ? {
            total: 91,
            next: null,
            items: Array(91).fill({
              item: { type: "track", id: "x".repeat(22), name: "mock" },
            }),
          }
        : { name: "mock", public: true },
  ),
);
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("SPOTIFY_CLIENT_ID", "test");
  vi.stubEnv("SPOTIFY_CLIENT_SECRET", "test");
  vi.stubGlobal("fetch", upstream);
  read = (await import("../lib/spotify/direct")).directPlaylist;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  upstream.mockReset();
});
async function get(n = 1, c = new AbortController(), refresh = false) {
  const response = await read(
    new URLSearchParams({
      url: String(n).padStart(22, "a"),
      refresh: String(refresh),
    }),
    c.signal,
    String(n),
  );
  if (!response) throw Error();
  return response;
}
it("serves 20 simultaneous 91-track reads with one token, metadata and items call", async () => {
  const responses = await Promise.all(Array.from({ length: 20 }, () => get()));
  for (const r of responses) expect((await r.json()).tracks).toHaveLength(91);
  expect(upstream).toHaveBeenCalledTimes(3);
  await Promise.all(Array.from({ length: 20 }, () => get()));
  expect(upstream).toHaveBeenCalledTimes(3);
});
it("shares auth across IDs, expires entries and keeps only 16", async () => {
  vi.useFakeTimers();
  await Promise.all([get(1), get(2)]);
  expect(upstream).toHaveBeenCalledTimes(5);
  expect((await (await get(1)).json()).meta.cache_hit).toBe(true);
  for (let i = 3; i <= 17; i++) await get(i);
  expect((await (await get(2)).json()).meta.cache_hit).toBe(false);
  await vi.advanceTimersByTimeAsync(61000);
  expect((await (await get(2)).json()).meta.cache_hit).toBe(false);
  expect((await (await get(2, undefined, true)).json()).meta.cache_hit).toBe(
    false,
  );
});
it("isolates cancellations and does not reuse abandoned reads", async () => {
  const c = new AbortController();
  const a = get(1, c),
    b = get();
  c.abort();
  expect((await a).status).toBe(504);
  expect((await b).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(3);
  const d = new AbortController();
  const abandoned = get(2, d);
  d.abort();
  expect((await abandoned).status).toBe(504);
  expect((await get(2)).status).toBe(200);
});
it.each(["quota", "rate"])(
  "respects %s cooldown across IDs without blocking cache hits",
  async (kind) => {
    vi.useFakeTimers();
    await get();
    upstream.mockResolvedValueOnce(
      Response.json(
        { error: { reason: kind === "quota" ? "QUOTA_EXCEEDED" : undefined } },
        { status: 429, headers: { "retry-after": "30" } },
      ),
    );
    expect((await get(2)).status).toBe(429);
    await vi.advanceTimersByTimeAsync(10000);
    const r = await get(3);
    expect(r.headers.get("x-spotify-limit")).toBe(kind);
    expect(r.headers.get("retry-after")).toBe("20");
    expect((await get()).status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(20000);
    expect((await get(3)).status).toBe(200);
  },
);
