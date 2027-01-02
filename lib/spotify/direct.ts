import { publicFields } from "./publicFields";
import { z } from "zod";
import { readTracks, SpotifyReadError } from "./readTracks";

type Token = { token: string; until: number };
let auth: Token | undefined;
let authorizing: Promise<Token> | undefined;
let blockedUntil = 0;
let quota = false;
class Limited extends SpotifyReadError {
  constructor(
    seconds: number,
    readonly exhausted: boolean,
  ) {
    super(429, "SPOTIFY_RATE_LIMITED", String(seconds));
  }
}
function checkCooldown() {
  const remaining = Math.ceil((blockedUntil - Date.now()) / 1000);
  if (remaining > 0) throw new Limited(remaining, quota);
}
type Entry = { body: string; until: number; bytes: number };
const cache = new Map<string, Entry>();
let bytes = 0;
function remove(id: string) {
  bytes -= cache.get(id)?.bytes ?? 0;
  cache.delete(id);
}
function remember(id: string, body: string) {
  const size = Buffer.byteLength(body);
  if (size > 4200000)
    throw new SpotifyReadError(422, "SPOTIFY_PLAYLIST_TOO_LARGE");
  remove(id);
  for (const [key, value] of cache) {
    if (
      value.until <= Date.now() ||
      cache.size >= 16 ||
      bytes + size > 8 * 1024 * 1024
    )
      remove(key);
  }
  cache.set(id, { body, bytes: size, until: Date.now() + 60000 });
  bytes += size;
}

export function spotifyPlaylistId(raw: string) {
  const id =
    /^(?:spotify:playlist:)?([a-zA-Z0-9]{22})$/.exec(raw)?.[1] ??
    /^https?:\/\/open\.spotify\.com\/playlist\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/i.exec(
      raw,
    )?.[1];
  return id;
}

async function json(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
  token = false,
) {
  checkCooldown();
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
    const status = token && ![429, 503].includes(res.status) ? 502 : res.status;

    const retry = res.headers.get("retry-after");
    if (status === 429) {
      const detail = await res.json().catch(() => null);
      const exhausted = detail?.error?.reason === "QUOTA_EXCEEDED";
      const seconds =
        retry && /^\d+$/.test(retry)
          ? Math.min(86400, Math.max(1, Number(retry)))
          : exhausted
            ? 60
            : 1;
      const until = Date.now() + seconds * 1000;
      if (until >= blockedUntil) {
        blockedUntil = until;
        quota = exhausted;
      }
      throw new Limited(seconds, exhausted);
    }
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
}
async function authorize(key: string, secret: string) {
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
        AbortSignal.timeout(15000),
        true,
      ),
    );
  return {
    token: token.access_token,
    until: Date.now() + 1000 * (token.expires_in - 60),
  };
}
async function load(
  id: string,
  key: string,
  secret: string,
  signal: AbortSignal,
) {
  checkCooldown();
  if (!auth || auth.until <= Date.now()) {
    authorizing ??= authorize(key, secret)
      .then((value) => (auth = value))
      .finally(() => {
        authorizing = undefined;
      });
    auth = await authorizing;
  }
  signal.throwIfAborted();
  const current = auth;
  try {
    const Authorization = "Bearer " + current.token;
    const result = await readTracks(
      id,
      (path) =>
        json(
          "https://api.spotify.com/v1/" + path,
          {
            headers: { Authorization },
          },
          signal,
        ),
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

    signal.throwIfAborted();
    remember(id, body);
    return body;
  } catch (error) {
    if (
      error instanceof SpotifyReadError &&
      error.status === 401 &&
      auth === current
    )
      auth = undefined;
    throw error;
  }
}
type Flight = {
  controller: AbortController;
  waiters: number;
  promise: Promise<string>;
};
const flights = new Map<string, Flight>();
async function shared(
  id: string,
  key: string,
  secret: string,
  abort: AbortSignal,
) {
  abort.throwIfAborted();
  let flight = flights.get(id);
  if (!flight) {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(85000),
    ]);
    const promise = load(id, key, secret, signal)
      .catch((error) => {
        if (signal.aborted)
          throw new SpotifyReadError(504, "SPOTIFY_UNAVAILABLE");
        throw error;
      })
      .finally(() => {
        if (flights.get(id)?.controller === controller) flights.delete(id);
      });
    flight = { controller, waiters: 0, promise };
    flights.set(id, flight);
  }
  flight.waiters++;
  let cancel: () => void = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => reject(new SpotifyReadError(504, "SPOTIFY_UNAVAILABLE"));
    abort.addEventListener("abort", cancel, { once: true });
  });
  try {
    return await Promise.race([flight.promise, cancelled]);
  } finally {
    abort.removeEventListener("abort", cancel);
    if (--flight.waiters === 0 && flights.get(id) === flight) {
      flights.delete(id);
      flight.controller.abort();
    }
  }
}
export async function directPlaylist(
  params: URLSearchParams,
  abort: AbortSignal,
  requestId: string,
) {
  const { SPOTIFY_CLIENT_ID: key, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  if (!key || !secret || (params.get("source") || "spotify") !== "spotify")
    return null;
  const id = spotifyPlaylistId(params.get("url")?.trim() || "");
  if (!id) return null;
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "x-request-id": requestId,
    "x-playlist-provider": "spotify",
  });

  try {
    abort.throwIfAborted();
    const cached = cache.get(id);
    if (
      cached &&
      cached.until > Date.now() &&
      !["1", "true"].includes(params.get("refresh") || "")
    ) {
      cache.delete(id);
      cache.set(id, cached);
      const data = JSON.parse(cached.body);
      data.meta.cache_hit = true;
      return Response.json(data, { headers });
    }
    remove(id);
    const body = await shared(id, key, secret, abort);
    headers.set("content-type", "application/json");
    return new Response(body, { headers });
  } catch (e) {
    const error =
      e instanceof SpotifyReadError
        ? e
        : new SpotifyReadError(
            abort.aborted ? 504 : 502,
            "SPOTIFY_UNAVAILABLE",
          );
    if (error instanceof Limited)
      headers.set("x-spotify-limit", error.exhausted ? "quota" : "rate");
    if (error.retryAfter) headers.set("retry-after", error.retryAfter);
    return Response.json(
      { code: error.code },
      { status: error.status, headers },
    );
  }
}
