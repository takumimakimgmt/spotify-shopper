import { NextRequest, NextResponse } from "next/server";
import { readTracks, SpotifyReadError } from "./readTracks";
import { readSession, SESSION_COOKIE, setCookie } from "./session";

function playlistId(raw: string): string | null {
  if (/^[A-Za-z0-9]{22}$/.test(raw)) return raw;
  if (/^spotify:playlist:[A-Za-z0-9]{22}$/.test(raw)) return raw.split(":")[2];
  try {
    const url = new URL(raw);
    const match =
      /^\/(?:intl-[A-Za-z]{2}\/)?playlist\/([A-Za-z0-9]{22})\/?$/.exec(
        url.pathname,
      );
    return url.protocol === "https:" &&
      url.hostname === "open.spotify.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      match
      ? match[1]
      : null;
  } catch {
    return null;
  }
}
export async function authenticatedPlaylist(
  req: NextRequest,
): Promise<NextResponse | null> {
  const session = readSession(req);
  if (!session) {
    if (req.cookies.has(SESSION_COOKIE)) {
      const res = NextResponse.json(
        { code: "SPOTIFY_LOGIN_EXPIRED" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
      setCookie(res, SESSION_COOKIE, "", 0);
      return res;
    }
    return null;
  }
  const id = playlistId((req.nextUrl.searchParams.get("url") || "").trim());
  if (
    !id ||
    (req.nextUrl.searchParams.get("source") || "spotify") !== "spotify"
  )
    return NextResponse.json(
      { code: "PLAYLIST_INVALID" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(22000)]);
  const read = async (path: string) => {
    const res = await fetch(`https://api.spotify.com/v1/${path}`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!res.ok) {
      const codes: Record<number, string> = {
        400: "SPOTIFY_PLAYLIST_RESTRICTED",
        401: "SPOTIFY_LOGIN_EXPIRED",
        403: "SPOTIFY_ACCESS_RESTRICTED",
        404: "SPOTIFY_PLAYLIST_UNAVAILABLE",
        429: "SPOTIFY_RATE_LIMITED",
      };
      const retry = res.headers.get("retry-after");
      throw new SpotifyReadError(
        codes[res.status] ? res.status : 502,
        codes[res.status] || "SPOTIFY_UNAVAILABLE",
        retry && /^\d+$/.test(retry)
          ? String(Math.min(86400, Math.max(1, Number(retry))))
          : undefined,
      );
    }
    // Do not forward provider response bodies or follow provider-supplied URLs.
    const text = await res.text();
    if (text.length > 2000000)
      throw new SpotifyReadError(502, "SPOTIFY_UNAVAILABLE");
    return JSON.parse(text);
  };
  try {
    return NextResponse.json(await readTracks(id, read), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const known =
      error instanceof SpotifyReadError
        ? error
        : new SpotifyReadError(502, "SPOTIFY_UNAVAILABLE");
    const headers: Record<string, string> = {
      "Cache-Control": "private, no-store",
    };
    if (known.retryAfter) headers["Retry-After"] = known.retryAfter;
    const res = NextResponse.json(
      { code: known.code },
      { status: known.status, headers },
    );
    if (known.status === 401) setCookie(res, SESSION_COOKIE, "", 0);
    return res;
  }
}
