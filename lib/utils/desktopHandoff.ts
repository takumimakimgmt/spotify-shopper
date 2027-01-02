const SPOTIFY_PLAYLIST_ID = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_PLAYLIST_URI = /^spotify:playlist:[A-Za-z0-9]{22}$/i;

export function isValidSpotifyPlaylistInput(raw: string): boolean {
  const input = raw.trim();
  if (/\s/.test(input)) return false;
  if (SPOTIFY_PLAYLIST_ID.test(input) || SPOTIFY_PLAYLIST_URI.test(input)) {
    return true;
  }

  try {
    const url = new URL(input);
    const [, type, id, ...rest] = url.pathname.split("/");
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.hostname.toLowerCase() === "open.spotify.com" &&
      !url.username &&
      !url.password &&
      !url.port &&
      rest.join("/") === "" &&
      type === "playlist" &&
      SPOTIFY_PLAYLIST_ID.test(id ?? "")
    );
  } catch {
    return false;
  }
}

function handoffId(input: string): string {
  if (!isValidSpotifyPlaylistInput(input)) return "";
  const value = input.trim();
  return SPOTIFY_PLAYLIST_ID.test(value)
    ? value
    : SPOTIFY_PLAYLIST_URI.test(value)
      ? value.slice(-22)
      : new URL(value).pathname.split("/")[2];
}

export function buildDesktopHandoffLink(origin: string, input: string): string {
  const id = handoffId(input);
  return id ? `${origin}?playlist=${id}` : "";
}

// Results and change comparisons are keyed by the original input, not its ID.
// Reuse that key on this device without changing what the shared link contains.
export function resolveHandoffInput(
  input: string,
  keys: readonly string[],
): string {
  const id = handoffId(input);
  if (!id || keys.includes(input)) return input;
  return keys.find((key) => handoffId(key) === id) ?? input;
}

export type HandoffPlaylistSources = {
  handoffInput?: string | null;
  playlistInput?: string | null;
  activePlaylist?: {
    sourceInput?: string | null;
    playlistInput?: string | null;
    id?: string | null;
  } | null;
  queryPlaylist?: string | null;
};

function handoffPlaylistCandidates({
  handoffInput,
  playlistInput,
  activePlaylist,
  queryPlaylist,
}: HandoffPlaylistSources) {
  return [
    handoffInput,
    playlistInput,
    activePlaylist?.sourceInput,
    activePlaylist?.playlistInput,
    activePlaylist?.id,
    queryPlaylist,
  ];
}

export function hasHandoffPlaylistSource(sources: HandoffPlaylistSources) {
  return handoffPlaylistCandidates(sources).some((candidate) =>
    Boolean(candidate?.trim()),
  );
}

export function getHandoffPlaylistSource(
  sources: HandoffPlaylistSources,
): string | null {
  // An invalid edit or a batch must never share the previously opened playlist.
  const typed = sources.handoffInput?.trim() || sources.playlistInput?.trim();
  if (typed) return isValidSpotifyPlaylistInput(typed) ? typed : null;
  for (const candidate of handoffPlaylistCandidates(sources)) {
    const source = candidate?.trim();
    if (source && isValidSpotifyPlaylistInput(source)) return source;
  }

  return null;
}

export function playlistFromSearchParams(
  searchParams: Pick<URLSearchParams, "get">,
): string | null {
  const playlist = searchParams.get("playlist");
  return playlist && isValidSpotifyPlaylistInput(playlist)
    ? playlist.trim()
    : null;
}
