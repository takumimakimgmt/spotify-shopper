import { recordRead } from "@/lib/usage/daily";
export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { readSession } from "@/lib/spotify/session";
import { authenticatedPlaylist } from "@/lib/spotify/playlist";
import { publicPlaylist } from "./public";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function GET(req: NextRequest) {
  const start = performance.now();
  let response: Response | undefined;
  try {
    response = await resolvePlaylist(req);
    return response;
  } finally {
    recordRead(req, response, performance.now() - start);
  }
}
async function resolvePlaylist(req: NextRequest) {
  // Public playlists use the same login-free path for every visitor.
  const response = await publicPlaylist(req);
  if (![400, 403, 404].includes(response.status) || !readSession(req))
    return response;
  const failure = await response
    .clone()
    .json()
    .catch(() => null);
  const code = failure?.code ?? failure?.detail?.code;
  if (
    ![
      "SPOTIFY_ACCESS_RESTRICTED",
      "SPOTIFY_PLAYLIST_UNAVAILABLE",
      "SPOTIFY_PLAYLIST_RESTRICTED",
    ].includes(code)
  )
    return response;
  // Private / restricted playlists may be read with this visitor's valid session.
  return (await authenticatedPlaylist(req)) ?? response;
}
