"use client";
import type { ReactNode } from "react";
import type { ResultState } from "@/lib/types";
import type { FiltersState } from "@/lib/state/useFiltersState";
import { libraryCheckState, libraryStateHint } from "@/lib/domain/libraryMatch";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import ResultsSearchTools from "./ResultsSearchTools";
function SkippedTracks({ result }: { result: ResultState }) {
  const { t } = useI18n();
  const {
    source_track_count: source,
    skipped_track_count: skipped,
    skipped_local_count: local,
    skipped_unavailable_count: unavailable,
  } = result.meta ?? {};
  // Use the full playlist, never the current page, search or XML filter.
  const loaded = result.tracks.length;
  if (result.errorText || result.total !== loaded) return null;
  const total =
    typeof source === "number" && Number.isSafeInteger(source)
      ? source
      : typeof skipped === "number" && Number.isSafeInteger(skipped)
        ? loaded + skipped
        : loaded;
  const missing = total - loaded;
  if (missing <= 0) return null;
  const breakdown =
    typeof local === "number" &&
    typeof unavailable === "number" &&
    Number.isSafeInteger(local) &&
    Number.isSafeInteger(unavailable) &&
    local >= 0 &&
    unavailable >= 0 &&
    local + unavailable === missing;
  return (
    <p role="status" className="text-sm leading-6 text-amber-200">
      {t("Loaded {loaded} of {total} Spotify entries. Skipped {missing}.", {
        loaded,
        total,
        missing,
      })}{" "}
      {breakdown
        ? t(
            "Local files: {local} · Unavailable or unsupported: {unavailable}",
            { local, unavailable },
          )
        : t(
            "Local files and unavailable or unsupported items cannot be checked.",
          )}
    </p>
  );
}

export default function ResultsFilterBar({
  browseOnly = false,
  result,
  filters,
  queue,
}: {
  browseOnly?: boolean;
  result: ResultState;
  filters: FiltersState;
  queue: ReactNode;
}) {
  const { t } = useI18n();
  const counts = { matched: 0, absent: 0, review: 0, unchecked: 0 };
  for (const track of result.tracks) counts[libraryCheckState(track)]++;
  const tabs = [
    ["all", "All", result.tracks.length],
    ["toBuy", "Not in XML", counts.absent],
    ["owned", "Matched / confirmed", counts.matched],
    ["unknown", "Needs review", counts.review],
    ["unchecked", "Not checked", counts.unchecked],
  ] as const;
  const selected = filters.categoryFilter;
  const simple = browseOnly && selected === "all";
  const hint =
    selected === "unchecked" && counts.unchecked === 0
      ? "No unchecked tracks in this result."
      : selected === "unchecked" && result.hasRekordboxData
        ? "These tracks do not have a usable XML result. Check this playlist again."
        : selected === "all"
          ? result.hasRekordboxData
            ? "Choose a category to review matches, missing recordings or versions that need checking."
            : libraryStateHint("unchecked")
          : libraryStateHint(
              (
                {
                  toBuy: "absent",
                  owned: "matched",
                  unknown: "review",
                  unchecked: "unchecked",
                } as const
              )[selected],
            );
  return (
    <div className="space-y-2 bg-background lg:sticky lg:top-0 lg:z-20">
      <SkippedTracks result={result} />
      <div
        className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-y border-white/15 bg-surface px-3 py-2 lg:items-end ${simple ? "lg:grid-cols-[auto_minmax(0,1fr)_auto]" : ""}`}
      >
        {simple ? (
          <p
            role="status"
            className="col-span-2 text-sm text-secondary lg:col-span-1 lg:flex lg:min-h-11 lg:items-center"
          >
            {t("Not checked")} · {result.tracks.length}
          </p>
        ) : (
          <div
            role="group"
            aria-label={t("Track status filter")}
            className="col-span-2 flex flex-wrap gap-1"
          >
            {tabs.map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                aria-pressed={selected === key}
                onClick={() => filters.setCategoryFilter(key)}
                className={`min-h-11 rounded-lg px-3 py-2 text-sm ${selected === key ? "bg-white/10 text-foreground" : "text-muted hover:text-foreground"}`}
              >
                <span>{t(label)}</span>{" "}
                <span className="ml-1 tabular-nums">{count}</span>
              </button>
            ))}
          </div>
        )}
        <div className="hidden lg:block">
          <ResultsSearchTools filters={filters} />
        </div>
        <details className="col-start-1 row-start-2 lg:hidden">
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-secondary">
            {t("Search and sort")}
            {filters.searchQuery ? ` · ${filters.searchQuery}` : ""}
          </summary>
          <ResultsSearchTools filters={filters} />
        </details>
        <div
          className={`col-start-2 row-start-2 justify-self-end ${simple ? "lg:col-start-3 lg:row-start-1" : ""}`}
        >
          {queue}
        </div>
      </div>
      {!simple && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p role="status" className="text-sm leading-6 text-secondary">
            {t(hint)}
          </p>
          {result.meta?.rekordbox?.library_track_count != null && (
            <p className="text-xs text-muted">
              {t("{count} XML entries checked on this device", {
                count: result.meta.rekordbox.library_track_count,
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
