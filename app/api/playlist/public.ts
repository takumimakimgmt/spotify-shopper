import type { NextRequest } from "next/server";
import { directPlaylist, spotifyPlaylistId } from "@/lib/spotify/direct";
const INVALID_SPOTIFY_PLAYLIST_MESSAGE =
  "Enter a Spotify playlist URL, URI, or ID.";

const MAX_RATE_LIMIT_BUCKETS = 10_000;
const RATE_LIMIT_PRUNE_INTERVAL = 256;

function boundedIntegerFromEnv(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

function getClientIp(req: NextRequest): string {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const platformForwarded = req.headers.get("x-vercel-forwarded-for");
  if (platformForwarded) {
    return platformForwarded.split(",").at(-1)?.trim() || "unknown";
  }

  const forwarded = req.headers.get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}

type Bucket = { resetAt: number; count: number };
const buckets = new Map<string, Bucket>();
let rateLimitChecks = 0;

function pruneRateLimitBuckets(now: number) {
  rateLimitChecks += 1;
  if (
    rateLimitChecks % RATE_LIMIT_PRUNE_INTERVAL !== 0 &&
    buckets.size < MAX_RATE_LIMIT_BUCKETS
  ) {
    return;
  }

  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }

  while (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    const oldestKey = buckets.keys().next().value as string | undefined;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

function checkRateLimit(
  req: NextRequest,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const limit = boundedIntegerFromEnv(
    "PLAYLIST_RATE_LIMIT_PER_MINUTE",
    30,
    1,
    10000,
  );
  const windowMs = 60_000;

  const key = getClientIp(req);
  const t = Date.now();
  pruneRateLimitBuckets(t);
  const b = buckets.get(key);

  if (!b || t >= b.resetAt) {
    buckets.set(key, { resetAt: t + windowMs, count: 1 });
    return { ok: true };
  }

  if (b.count >= limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((b.resetAt - t) / 1000)),
    };
  }

  b.count += 1;
  return { ok: true };
}

export function validateSpotifyPlaylistInput(raw: string | null) {
  return raw && raw.length <= 2048 && spotifyPlaylistId(raw.trim())
    ? { ok: true }
    : { ok: false, message: INVALID_SPOTIFY_PLAYLIST_MESSAGE };
}
export async function publicPlaylist(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const headers = new Headers({
    "cache-control": "private, no-store",
    "x-request-id": requestId,
  });
  const limit = checkRateLimit(req);
  if (!limit.ok) {
    headers.set("Retry-After", String(limit.retryAfterSec));
    return Response.json(
      { error: "rate_limited", message: "Too many requests", requestId },
      { status: 429, headers },
    );
  }
  const params = req.nextUrl.searchParams;
  if (
    !validateSpotifyPlaylistInput(params.get("url")).ok ||
    (params.get("source") || "spotify") !== "spotify"
  )
    return Response.json(
      {
        error: "invalid_input",
        message: INVALID_SPOTIFY_PLAYLIST_MESSAGE,
        requestId,
      },
      { status: 400, headers },
    );
  return (
    (await directPlaylist(params, req.signal, requestId)) ??
    Response.json(
      { code: "SPOTIFY_UNAVAILABLE", requestId },
      { status: 503, headers },
    )
  );
}
