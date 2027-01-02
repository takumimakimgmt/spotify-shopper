// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  publicPlaylist,
  validateSpotifyPlaylistInput,
} from "@/app/api/playlist/public";

const playlistId = "588N4Kt4446o660ARpswUD";
const invalidMessage = "Enter a Spotify playlist URL, URI, or ID.";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
describe("validateSpotifyPlaylistInput", () => {
  test.each([
    [
      "full URL with query string",
      `https://open.spotify.com/playlist/${playlistId}?si=99a8b205eabf4bb0`,
    ],
    [
      "full URL without query string",
      `https://open.spotify.com/playlist/${playlistId}`,
    ],
    ["http URL", `http://open.spotify.com/playlist/${playlistId}`],
    ["Spotify URI", `spotify:playlist:${playlistId}`],
    ["raw playlist ID", playlistId],
  ])("accepts %s", (_name, input) => {
    expect(validateSpotifyPlaylistInput(input)).toEqual({ ok: true });
  });

  test.each([
    ["empty string", ""],
    ["random text", "not a playlist"],
    ["Spotify track URL", `https://open.spotify.com/track/${playlistId}`],
    ["Spotify album URL", `https://open.spotify.com/album/${playlistId}`],
    ["non-Spotify URL", `https://example.com/playlist/${playlistId}`],
    ["malformed URI", "spotify:playlist:not-a-valid-id"],
  ])("rejects %s", (_name, input) => {
    expect(validateSpotifyPlaylistInput(input)).toEqual({
      ok: false,
      message: invalidMessage,
    });
  });

  test("rejects null", () => {
    expect(validateSpotifyPlaylistInput(null)).toEqual({
      ok: false,
      message: invalidMessage,
    });
  });
});

test.each(["", "?url=bad", "?url=" + playlistId + "&source=apple"])(
  "rejects invalid query %s without network",
  async (query) => {
    const fetch = vi.spyOn(globalThis, "fetch");
    expect(
      (
        await publicPlaylist(
          new NextRequest("https://app.example/api/playlist" + query),
        )
      ).status,
    ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  },
);
test("missing credentials fail closed and per-IP limit remains active", async () => {
  vi.stubEnv("SPOTIFY_CLIENT_SECRET", undefined);
  vi.stubEnv("PLAYLIST_RATE_LIMIT_PER_MINUTE", "1");
  const fetch = vi.spyOn(globalThis, "fetch");
  const req = new NextRequest(
    "https://app.example/api/playlist?url=" + playlistId,
    { headers: { "x-real-ip": "192.0.2.1" } },
  );
  expect((await publicPlaylist(req)).status).toBe(503);
  const limited = await publicPlaylist(req);
  expect(limited.status).toBe(429);
  expect(limited.headers.has("retry-after")).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});
