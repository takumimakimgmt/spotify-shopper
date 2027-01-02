// @vitest-environment node
import { it, expect, vi, afterEach, beforeEach } from "vitest";
const id = "a".repeat(22);
const request = vi.fn();
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("SPOTIFY_DIRECT_ENABLED", "true");
  vi.stubEnv("SPOTIFY_CLIENT_ID", "test");
  vi.stubEnv("SPOTIFY_CLIENT_SECRET", "test");
  vi.stubGlobal(
    "fetch",
    request
      .mockReset()
      .mockResolvedValueOnce(
        Response.json({ access_token: "token", expires_in: 3600 }),
      ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function get(refresh = false) {
  const { directPlaylist } = await import("../lib/spotify/direct");
  return directPlaylist(
    new URLSearchParams({ url: id, refresh: String(refresh) }),
    new AbortController().signal,
    "request",
  );
}
it("leaves disabled requests to Render", async () => {
  vi.stubEnv("SPOTIFY_DIRECT_ENABLED", "false");
  expect(await get()).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
it("never loads private items with app credentials", async () => {
  request.mockResolvedValueOnce(
    Response.json({ name: "private", public: false }),
  );
  expect((await get())?.status).toBe(403);
  expect(request).toHaveBeenCalledTimes(2);
});
it.each([429, 503])(
  "preserves %i and retry delay without retry",
  async (status) => {
    request.mockResolvedValueOnce(
      new Response("hidden", { status, headers: { "Retry-After": "45" } }),
    );
    const res = await get();
    expect(res?.status).toBe(status);
    expect(res?.headers.get("retry-after")).toBe("45");
    expect(await res?.text()).not.toContain("hidden");
    expect(request).toHaveBeenCalledTimes(2);
  },
);
it("paginates, retains relinked URLs, caches only complete reads and refreshes", async () => {
  const spotify = "https://open.spotify.com/track/" + "b".repeat(22);
  const info = () => Response.json({ name: "public", public: true });
  request
    .mockResolvedValueOnce(info())
    .mockResolvedValueOnce(
      Response.json({
        items: [
          {
            item: { type: "track", id, name: "a", external_urls: { spotify } },
          },
        ],
        total: 2,
        next: "untrusted",
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ items: [{ track: null }], total: 2, next: null }),
    );
  expect(await (await get())?.json()).toMatchObject({
    tracks: [{ spotify_url: spotify }],
    meta: { skipped_unavailable_count: 1 },
  });
  expect(request.mock.calls[3][0]).toContain("offset=1");
  expect((await (await get())?.json()).meta.cache_hit).toBe(true);
  request
    .mockResolvedValueOnce(info())
    .mockResolvedValueOnce(Response.json({ items: [], total: 2, next: null }));
  expect((await get(true))?.status).toBe(502);
  expect(request).toHaveBeenCalledTimes(6);
});
it("keeps v1 export keys and store searches", async () => {
  const { publicFields } = await import("../lib/spotify/publicFields");
  const fields = publicFields({
    title: "A (Mix)",
    artist: "B, C",
    album: "D|E",
    isrc: "xy",
  });
  expect(fields.track_key_primary).toBe("isrc:XY");
  expect(fields.track_key_fallback).toBe("norm:a|b|d／e");
  expect(fields.links.beatport).toBe(
    "https://www.beatport.com/search?q=A+%28Mix%29+B%2C+C",
  );
});
