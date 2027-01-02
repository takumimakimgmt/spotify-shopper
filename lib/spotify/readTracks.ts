import { z } from "zod";
const item = z
  .object({
    id: z.string().nullable().optional(),
    type: z.string(),
    external_urls: z.unknown().optional(),
    name: z.string(),
    is_local: z.boolean().optional(),
    duration_ms: z.unknown().nullish(),
    artists: z.array(z.object({ name: z.string() })).optional(),
    album: z.object({ name: z.string() }).optional(),
    external_ids: z.object({ isrc: z.string().optional() }).optional(),
  })
  .passthrough();
const entry = z.object({
  item: item.nullable().optional(),
  track: item.nullable().optional(),
  is_local: z.boolean().optional(),
});
const pageSchema = z.object({
  items: z.array(entry),
  total: z.number().int().nonnegative(),
  next: z.string().nullable(),
});
export class SpotifyReadError extends Error {
  constructor(
    public status: number,
    public code: string,
    public retryAfter?: string,
  ) {
    super(code);
  }
}

export async function readTracks(
  id: string,
  read: (path: string) => Promise<unknown>,
  publicOnly = false,
) {
  const playlist = z
    .object({ name: z.string(), public: z.unknown().optional() })
    .parse(
      await read(
        `playlists/${id}?fields=name${publicOnly ? ",public&market=JP" : ""}`,
      ),
    );
  if (publicOnly && playlist.public !== true)
    throw new SpotifyReadError(403, "SPOTIFY_ACCESS_RESTRICTED");
  const tracks = [];
  let total = 0,
    skippedLocal = 0,
    skippedUnavailable = 0;
  let complete = false;
  for (let offset = 0; offset < 10000; ) {
    const page = pageSchema.parse(
      await read(
        `playlists/${id}/items?limit=${publicOnly ? "100&market=JP" : "50"}&offset=${offset}`,
      ),
    );
    if (publicOnly && offset && total !== page.total)
      throw new SpotifyReadError(502, "SPOTIFY_UNAVAILABLE");
    total = page.total;
    if (total > 10000)
      throw new SpotifyReadError(422, "SPOTIFY_PLAYLIST_TOO_LARGE");
    for (const row of page.items) {
      const track = row.item ?? row.track;
      if (row.is_local || track?.is_local) {
        skippedLocal++;
        continue;
      }
      if (
        !track ||
        track.type !== "track" ||
        !track.id ||
        !/^[A-Za-z0-9]{22}$/.test(track.id)
      ) {
        skippedUnavailable++;
        continue;
      }
      const duration =
        typeof track.duration_ms === "number" &&
        Number.isInteger(track.duration_ms) &&
        track.duration_ms > 0
          ? track.duration_ms
          : undefined;
      tracks.push({
        title: track.name,
        ...(duration ? { duration_ms: duration } : {}),
        artist: (track.artists || []).map((a) => a.name).join(", "),
        album: track.album?.name || "",
        isrc: track.external_ids?.isrc,
        spotify_url: publicOnly
          ? publicTrackUrl(track.external_urls, track.id)
          : `https://open.spotify.com/track/${track.id}`,
        links: {},
        owned: null,
      });
    }
    offset += page.items.length;
    if (publicOnly && (offset > total || (page.next && offset === total)))
      throw new SpotifyReadError(502, "SPOTIFY_UNAVAILABLE");
    if (!page.next) {
      if (offset < total)
        throw new SpotifyReadError(502, "SPOTIFY_UNAVAILABLE");
      complete = true;
      break;
    }
    if (!page.items.length)
      throw new SpotifyReadError(502, "SPOTIFY_UNAVAILABLE");
  }
  if (!complete) throw new SpotifyReadError(422, "SPOTIFY_PLAYLIST_TOO_LARGE");

  return {
    playlist_id: id,
    playlist_name: playlist.name,
    playlist_url: `https://open.spotify.com/playlist/${id}`,
    tracks,
    meta: {
      cache_hit: false,
      source_track_count: total,
      analyzed_track_count: tracks.length,
      skipped_local_count: skippedLocal,
      skipped_unavailable_count: skippedUnavailable,
    },
  };
}
function publicTrackUrl(urls: unknown, id: string) {
  const url = z
    .object({
      spotify: z
        .string()
        .regex(/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/),
    })
    .safeParse(urls);
  return url.success
    ? url.data.spotify
    : "https://open.spotify.com/track/" + id;
}
