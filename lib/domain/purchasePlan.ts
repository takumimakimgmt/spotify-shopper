import type { PlaylistRow, ResultState } from "../types";
import { recordingKey } from "./recordingIdentity";
import { effectiveOwned } from "./libraryMatch";

export type PurchasePlanEntry = {
  id: string;
  track: PlaylistRow;
  source: ResultState;
  playlists: Array<{ url: string; title: string }>;
};
export function blockedRecordingIds(results: Array<[string, ResultState]>) {
  const blocked = new Set<string>();
  for (const [, result] of results) {
    for (const track of result.tracks) {
      if (effectiveOwned(track) !== false) blocked.add(recordingKey(track));
    }
  }
  return blocked;
}

export function buildPurchasePlan(
  results: Array<[string, ResultState]>,
  blocked = blockedRecordingIds(results),
): PurchasePlanEntry[] {
  const groups = new Map<string, PurchasePlanEntry>();
  for (const [url, result] of results) {
    for (const track of result.tracks) {
      if (effectiveOwned(track) !== false) continue;
      const key = recordingKey(track);
      if (blocked.has(key)) continue;
      let group = groups.get(key);
      if (!group) {
        group = { id: key, track, source: result, playlists: [] };
        groups.set(key, group);
      }
      const playlistKey = result.playlist_id || url;
      if (!group.playlists.some((p) => p.url === playlistKey))
        group.playlists.push({ url: playlistKey, title: result.title });
    }
  }
  return [...groups.values()].sort(
    (a, b) =>
      b.playlists.length - a.playlists.length ||
      a.track.title.localeCompare(b.track.title),
  );
}
