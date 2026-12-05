import type { PlaylistRow, TrackCategory } from "../types";
import {
  categorizeTrack,
  effectiveOwned,
  libraryCheckState,
} from "../domain/libraryMatch";
import { buildSearchHaystack } from "@/lib/utils/normalize";
import { normalizeTitle, normalizeArtist } from "../utils/normalize";

export interface FilterOptions {
  changesOnly?: boolean;
  categoryFilter: "all" | "toBuy" | "owned" | "unknown" | "unchecked";
  searchQuery: string;
  sortKey: "none" | "artist" | "album" | "title";
}

/** Raw change status. Translations of "unchanged" must not be used for this check. */
export function allChangesUnchanged(
  tracks: ReadonlyArray<{ changeStatus?: string }>,
): boolean {
  return tracks.every((track) => track.changeStatus === "unchanged");
}

/**
 * Pure selector: compute displayedTracks from result + filters.
 * Single source of truth for derived track list.
 */
export function selectDisplayedTracks(
  tracks: PlaylistRow[],
  options: FilterOptions,
): PlaylistRow[] {
  const safeTracks = Array.isArray(tracks) ? tracks : [];
  let filtered = options.changesOnly
    ? safeTracks.filter((t) => t.changeStatus !== "unchanged")
    : safeTracks;
  // Filter by search (normalized, haystack)
  if (options.searchQuery.trim()) {
    const q = buildSearchHaystack([options.searchQuery]);
    filtered = filtered.filter((t) => {
      const hay = buildSearchHaystack([t.title, t.artist, t.album, t.label]);
      return hay.includes(q);
    });
  }

  // Sort (normalized)
  if (options.sortKey === "artist") {
    filtered = [...filtered].sort((a, b) =>
      normalizeArtist(a.artist).localeCompare(normalizeArtist(b.artist)),
    );
  } else if (options.sortKey === "album") {
    filtered = [...filtered].sort((a, b) =>
      (a.album ?? "").localeCompare(b.album ?? ""),
    );
  } else if (options.sortKey === "title") {
    filtered = [...filtered].sort((a, b) =>
      normalizeTitle(a.title).localeCompare(normalizeTitle(b.title)),
    );
  }

  // Category filter
  if (options.categoryFilter === "owned") {
    filtered = filtered.filter((t) => categorizeTrack(t) === "owned");
  } else if (options.categoryFilter === "toBuy") {
    filtered = filtered.filter((t) => categorizeTrack(t) === "checkout");
  } else if (options.categoryFilter === "unknown") {
    filtered = filtered.filter((t) => libraryCheckState(t) === "review");
  }

  if (options.categoryFilter === "unchecked")
    filtered = filtered.filter((t) => libraryCheckState(t) === "unchecked");
  return filtered;
}

/**
 * Pure selector: compute owned/toBuy counts from result.
 */
export function selectTrackCounts(tracks: PlaylistRow[]): {
  ownedCount: number;
  toBuyCount: number;
  unknownCount: number;
} {
  const safeTracks = Array.isArray(tracks) ? tracks : [];
  return {
    ownedCount: safeTracks.filter((t) => effectiveOwned(t) === true).length,
    toBuyCount: safeTracks.filter((t) => effectiveOwned(t) === false).length,
    unknownCount: safeTracks.filter((t) => effectiveOwned(t) == null).length,
  };
}

/**
 * Category labels mapping (UI constant).
 */
export const categoryLabels: Record<"all" | TrackCategory, string> = {
  all: "All",
  checkout: "Not in XML",
  owned: "Matched / confirmed",
  unknown: "Needs review",
};
