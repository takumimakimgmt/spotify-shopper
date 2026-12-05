// @vitest-environment node
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { normalizeTracks } from "@/lib/api/normalize";
import { PlaylistResponseSchema } from "@/lib/api/responseSchemas";
import { matchLibrary } from "@/lib/rekordbox/localMatcher";
import { authenticatedPlaylist } from "@/lib/spotify/playlist";
import { seal, SESSION_COOKIE } from "@/lib/spotify/session";

const origin = "https://www.playlistshopper.com";
const playlistId = "1111111111111111111111";
const trackId = "2222222222222222222222";

function session() {
  return seal(
    { accessToken: "opaque_test_token", expiresAt: Date.now() + 60000 },
    "session",
  );
}

function spotifyTrack(name: string, duration?: number | null) {
  return {
    item: {
      id: trackId,
      type: "track",
      name,
      artists: [{ name: "Artist" }],
      album: { name: "Album" },
      ...(duration === undefined ? {} : { duration_ms: duration }),
    },
  };
}

beforeEach(() => {
  vi.stubEnv("SPOTIFY_CLIENT_ID", "test-client");
  vi.stubEnv("SPOTIFY_REDIRECT_URI", origin + "/api/spotify/callback");
  vi.stubEnv("SPOTIFY_SESSION_SECRET", randomBytes(32).toString("hex"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function classify(
  tracks: Array<{
    title: string;
    artist: string;
    album?: string;
    durationMs?: number;
  }>,
) {
  return matchLibrary(
    tracks.map((track) => ({
      title: track.title,
      artist: track.artist,
      album: track.album ?? "",
      duration_ms: track.durationMs,
    })),
    [
      {
        title: "Song",
        artist: "Artist",
        album: "Album",
        duration_ms: 240000,
      },
    ],
  );
}

it("classifies a supplied duration conflict through the authenticated fetch path", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve(
        Response.json(
          String(url).includes("/items?")
            ? {
                items: [
                  spotifyTrack("Song", 180000),
                  spotifyTrack("Song", null),
                  spotifyTrack("Other Song", 240000),
                ],
                total: 3,
                next: null,
              }
            : { name: "Private list" },
        ),
      ),
    ),
  );
  const response = await authenticatedPlaylist(
    new NextRequest(origin + `/api/playlist?url=${playlistId}`, {
      headers: { cookie: `${SESSION_COOKIE}=${session()}` },
    }),
  );
  const body = PlaylistResponseSchema.parse(await response!.json());
  expect(body.tracks.map((track) => track.duration_ms)).toEqual([
    180000,
    undefined,
    240000,
  ]);
  const rows = normalizeTracks(body);
  expect(rows.map((row) => row.durationMs)).toEqual([
    180000,
    undefined,
    240000,
  ]);
  const matches = classify(rows);
  expect(matches[0]).toMatchObject({
    owned: null,
    owned_reason: "duration_mismatch",
  });
  expect(matches[0].library_match.requested_duration_ms).toBe(180000);
  expect(matches[0].library_match.matched_duration_ms).toBe(240000);
  expect(matches[1]).toMatchObject({ owned: true, owned_reason: "exact" });
  expect(matches[1].library_match.requested_duration_ms).toBeUndefined();
  expect(matches[2]).toMatchObject({ owned: false, owned_reason: null });
});

it("returns the whole playlist when one authenticated track has an invalid duration", async () => {
  const samples: Array<[string, unknown, boolean]> = [
    ["Whole", 240000, true],
    ["String", "240000", true],
    ["Null", null, true],
    ["Zero", 0, true],
    ["Negative", -5, true],
    ["Decimal", 180000.5, true],
    ["Flag", true, true],
    ["Missing", undefined, false],
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve(
        Response.json(
          String(url).includes("/items?")
            ? {
                items: samples.map(([name, duration, include]) => ({
                  item: {
                    id: trackId,
                    type: "track",
                    name,
                    artists: [{ name: "Artist" }],
                    album: { name: "Album" },
                    ...(include ? { duration_ms: duration } : {}),
                  },
                })),
                total: samples.length,
                next: null,
              }
            : { name: "Private list" },
        ),
      ),
    ),
  );
  const response = await authenticatedPlaylist(
    new NextRequest(origin + `/api/playlist?url=${playlistId}`, {
      headers: { cookie: `${SESSION_COOKIE}=${session()}` },
    }),
  );
  expect(response!.status).toBe(200);
  const body = await response!.json();
  expect(body.tracks).toHaveLength(samples.length);
  expect(body.tracks.map((track: { title: string }) => track.title)).toEqual(
    samples.map(([name]) => name),
  );
  expect(
    body.tracks.map((track: { duration_ms?: number }) => track.duration_ms),
  ).toEqual([
    240000,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

it("accepts a public playlist payload without inventing a missing duration", () => {
  const parsed = PlaylistResponseSchema.parse({
    playlist_id: playlistId,
    playlist_name: "Public",
    tracks: [
      { title: "Song", artist: "Artist", album: "Album", duration_ms: 180000 },
      { title: "Song", artist: "Artist", album: "Album", duration_ms: null },
      { title: "Song (Remix)", artist: "Artist", duration_ms: 240000 },
    ],
  });
  const rows = normalizeTracks(parsed);
  expect(rows.map((row) => row.durationMs)).toEqual([
    180000,
    undefined,
    240000,
  ]);
  const matches = classify(rows);
  expect(matches[0].owned_reason).toBe("duration_mismatch");
  expect(matches[0].owned).toBeNull();
  expect(matches[1].owned_reason).toBe("exact");
  expect(matches[2].owned).toBeNull();
  expect(matches[2].owned_reason).not.toBe("exact");
});
