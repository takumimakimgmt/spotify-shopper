"use client";
import XmlHelp from "./XmlHelp";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import React, { useEffect, useState, useRef } from "react";
import type { PlaylistRow, ResultState } from "../../lib/types";

import ErrorAlert from "./ErrorAlert";
import { LOCAL_RULES_VERSION } from "@/lib/rekordbox/localMatcher";
import { MAX_XML_BYTES } from "@/lib/constants";

interface SidePanelsProps {
  currentResult: ResultState;
  ownedCount: number;
  toBuyCount: number;
  unknownCount: number;
  displayedTracks: PlaylistRow[];
  rekordboxFile: File | null;
  rekordboxDate?: string | null;
  applySnapshotWithXml: (
    file: File,
    current: ResultState,
    displayedTracks: PlaylistRow[],
    signal?: AbortSignal,
    onCommit?: () => void,
  ) => Promise<void>;
  handleExportCSV: () => void;
}

export function SidePanels({
  currentResult,
  ownedCount: _ownedCount,
  toBuyCount: _toBuyCount,
  unknownCount: _unknownCount,
  displayedTracks: _displayedTracks,
  // rekordboxFile,
  // rekordboxDate,
  applySnapshotWithXml,
  handleExportCSV,
}: SidePanelsProps) {
  const { language, t: tr } = useI18n();

  const uploadRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const committingRef = useRef(false);
  const [matching, setMatching] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [matchMessage, setMatchMessage] = useState<string | null>(null);
  const [xmlError, setXmlError] = useState<string | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  const cancelCheck = () => {
    if (committingRef.current) return;
    abortRef.current?.abort();
  };
  const handleXmlChange: React.ChangeEventHandler<HTMLInputElement> = async (
    ev,
  ) => {
    const file = ev.target.files?.[0];
    if (!file || abortRef.current) return;
    if (file.size > MAX_XML_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      setXmlError(
        `XML is too large (${mb} MB). Maximum 50 MB. Choose a smaller export and check which library tracks it covers.`,
      );
      ev.target.value = "";
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    committingRef.current = false;
    try {
      setMatching(true);
      setCommitting(false);
      setMatchMessage(null);
      setXmlError(null);
      await applySnapshotWithXml(
        file,
        currentResult,
        currentResult.tracks,
        controller.signal,
        () => {
          committingRef.current = true;
          setCommitting(true);
        },
      );
      setMatchMessage(
        tr("Checked all {count} tracks.", {
          count: currentResult.tracks.length,
        }),
      );
    } catch (e: unknown) {
      if (
        controller.signal.aborted ||
        (e instanceof DOMException && e.name === "AbortError")
      ) {
        setMatchMessage("Check cancelled. Saved results were kept.");
        return;
      }
      const errorMsg = e instanceof Error ? e.message : String(e);
      setXmlError(`XML apply failed: ${errorMsg}`);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      committingRef.current = false;
      setCommitting(false);
      setMatching(false);
      ev.target.value = "";
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <input
        ref={uploadRef}
        type="file"
        accept=".xml"
        aria-label={tr("Check all tracks against XML")}
        className="hidden"
        onChange={handleXmlChange}
      />
      {(!currentResult.hasRekordboxData ||
        currentResult.meta?.ownership_rules_version !==
          LOCAL_RULES_VERSION) && (
        <div className="contents">
          <button
            type="button"
            disabled={
              committing || (!matching && currentResult.tracks.length === 0)
            }
            onClick={() =>
              matching ? cancelCheck() : uploadRef.current?.click()
            }
            className="ps-action-secondary"
          >
            {tr(matching ? "Cancel" : "Check with rekordbox XML")}
          </button>
          <p className="min-w-0 flex-[1_1_18rem] text-sm leading-5 text-secondary">
            {tr(
              matching
                ? "Checking all tracks…"
                : !currentResult.hasRekordboxData
                  ? "Search Beatport or Bandcamp now. Check your XML to save missing tracks to Buy Later."
                  : "Add XML to check your library. Browsing and store search still work without it.",
            )}
          </p>
          {!matching && !currentResult.hasRekordboxData && <XmlHelp />}
        </div>
      )}
      {matchMessage && (
        <p role="status" className="text-sm text-secondary">
          {tr(matchMessage)}
        </p>
      )}
      {xmlError && (
        <div>
          <ErrorAlert title={tr("XML Error")} message={xmlError} />
        </div>
      )}
      <details className="min-w-0 text-sm text-muted open:basis-full">
        <summary className="cursor-pointer py-2">
          {tr("Playlist tools and XML")}
        </summary>
        <div className="space-y-2 py-3">
          <div className="flex flex-col gap-3 text-sm text-muted lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              {currentResult.rekordboxMeta && (
                <div className="truncate">
                  XML: {currentResult.rekordboxMeta.filename ?? "—"}
                  <span className="ml-2">
                    {tr("Updated:")}{" "}
                    {currentResult.rekordboxMeta.updatedAtISO &&
                    Number.isFinite(
                      Date.parse(currentResult.rekordboxMeta.updatedAtISO),
                    ) &&
                    Date.parse(currentResult.rekordboxMeta.updatedAtISO) > 0
                      ? new Date(
                          currentResult.rekordboxMeta.updatedAtISO,
                        ).toLocaleString(
                          language === "ja" ? "ja-JP" : "en-GB",
                          {
                            dateStyle: "medium",
                            timeStyle: "short",
                          },
                        )
                      : tr("Date unknown")}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 lg:justify-end">
              {currentResult.playlistUrl && (
                <a
                  href={currentResult.playlistUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-9 rounded-md border border-white/15 px-3 py-2 text-slate-200 hover:border-white/30 hover:text-white"
                >
                  {tr("Open playlist")}
                </a>
              )}
              <button
                type="button"
                disabled={
                  committing || (!matching && currentResult.tracks.length === 0)
                }
                onClick={() =>
                  matching ? cancelCheck() : uploadRef.current?.click()
                }
                className="min-h-9 rounded-md border border-white/15 px-3 py-2 text-slate-200 hover:border-white/30 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                {matching ? tr("Cancel") : tr("Check all tracks against XML")}
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="min-h-9 rounded-md border border-white/15 px-3 py-2 text-slate-200 hover:border-white/30 hover:text-white"
              >
                {tr("Export CSV")}
              </button>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}

export default SidePanels;
