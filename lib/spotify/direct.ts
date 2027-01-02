import { publicFields } from "./publicFields";
import { z } from "zod";
import { readTracks, SpotifyReadError } from "./readTracks";

let auth: { token: string; until: number } | undefined;
let cache:
  | { id: string; until: number; data: Awaited<ReturnType<typeof readTracks>> }
  | undefined;

export async function directPlaylist(
  params: URLSearchParams,
  abort: AbortSignal,
  requestId: string,
) {
  const {
    SPOTIFY_CLIENT_ID: key,
    SPOTIFY_CLIENT_SECRET: secret,
    SPOTIFY_DIRECT_ENABLED: flag,
  } = process.env;
  const trial =
    process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "probe/spotify-direct";
  if (
    !(flag === undefined ? trial : flag === "true") ||
    !key ||
    !secret ||
    (params.get("source") || "spotify") !== "spotify"
  )
    return null;
  const raw = params.get("url")?.trim() || "";
  const id =
    /^(?:spotify:playlist:)?([a-zA-Z0-9]{22})$/.exec(raw)?.[1] ??
    /^https?:\/\/open\.spotify\.com\/playlist\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/i.exec(
      raw,
    )?.[1];
  if (!id) return null;
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "x-request-id": requestId,
    "x-playlist-provider": "spotify",
  });
  const signal = AbortSignal.any([abort, AbortSignal.timeout(85000)]);
  const json = async (url: string, init: RequestInit, token = false) => {
    const res = await fetch(url, {
      ...init,
      signal,
      cache: "no-store",
      redirect: "error",
    });
    if (!res.ok) {
      const codes: Record<number, string> = {
        400: "SPOTIFY_PLAYLIST_RESTRICTED",
        403: "SPOTIFY_ACCESS_RESTRICTED",
        404: "SPOTIFY_PLAYLIST_UNAVAILABLE",
        429: "SPOTIFY_RATE_LIMITED",
        503: "SPOTIFY_UNAVAILABLE",
      };
      const status =
        token && ![429, 503].includes(res.status) ? 502 : res.status;
      if (status === 401) auth = undefined;
      const retry = res.headers.get("retry-after");
      throw new SpotifyReadError(
        codes[status] ? status : 502,
        codes[status] ?? "SPOTIFY_UNAVAILABLE",
        retry && /^\d+$/.test(retry)
          ? String(Math.min(86400, Math.max(1, Number(retry))))
          : undefined,
      );
    }
    const text = await res.text();
    if (text.length > 4000000) throw Error();
    return JSON.parse(text) as unknown;
  };
  try {
    if (
      cache?.id === id &&
      cache.until > Date.now() &&
      !["1", "true"].includes(params.get("refresh") || "")
    )
      return Response.json(
        { ...cache.data, meta: { ...cache.data.meta, cache_hit: true } },
        { headers },
      );
    if (cache?.id === id) cache = undefined;
    if (!auth || auth.until <= Date.now()) {
      const token = z
        .object({
          access_token: z.string().min(1),
          expires_in: z.number().positive(),
        })
        .parse(
          await json(
            "https://accounts.spotify.com/api/token",
            {
              method: "POST",
              headers: {
                Authorization:
                  "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
              },
              body: new URLSearchParams({ grant_type: "client_credentials" }),
            },
            true,
          ),
        );
      auth = {
        token: token.access_token,
        until: Date.now() + 1000 * (token.expires_in - 60),
      };
    }
    const Authorization = "Bearer " + auth.token;
    const result = await readTracks(
      id,
      (path) =>
        json("https://api.spotify.com/v1/" + path, {
          headers: { Authorization },
        }),
      true,
    );
    const data = {
      ...result,
      tracks: result.tracks.map((t) => ({
        ...t,
        apple_url: "",
        ...publicFields(t),
      })),
      meta: {
        ...result.meta,
        skipped_track_count:
          result.meta.source_track_count - result.tracks.length,
      },
    };
    const body = JSON.stringify(data);
    if (Buffer.byteLength(body) > 4200000)
      throw new SpotifyReadError(422, "SPOTIFY_PLAYLIST_TOO_LARGE");
    cache = { id, until: Date.now() + 60000, data };
    headers.set("content-type", "application/json");
    return new Response(body, { headers });
  } catch (e) {
    const error =
      e instanceof SpotifyReadError
        ? e
        : new SpotifyReadError(
            signal.aborted ? 504 : 502,
            "SPOTIFY_UNAVAILABLE",
          );
    if (error.retryAfter) headers.set("retry-after", error.retryAfter);
    return Response.json(
      { code: error.code },
      { status: error.status, headers },
    );
  }
}
