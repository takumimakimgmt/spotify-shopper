"use client";

import { useI18n } from "@/lib/i18n/LanguageProvider";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  buildDesktopHandoffLink,
  getHandoffPlaylistSource,
} from "@/lib/utils/desktopHandoff";

export default function MobileDesktopHandoff({
  handoffInput,
  playlistInput,
  activePlaylistInput,
  activePlaylistId,
  queryPlaylist,
}: {
  handoffInput?: string | null;
  playlistInput: string;
  activePlaylistInput?: string | null;
  activePlaylistId?: string | null;
  queryPlaylist?: string | null;
}) {
  const { t: tr } = useI18n();

  const [feedback, setFeedback] = useState<{
    link: string;
    copied: boolean;
  } | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );
  const playlistSources = {
    handoffInput,
    playlistInput,
    activePlaylist: {
      sourceInput: activePlaylistInput,
      id: activePlaylistId,
    },
    queryPlaylist,
  };
  const sourcePlaylistInput = getHandoffPlaylistSource(playlistSources);
  const desktopLink = useMemo(() => {
    if (!sourcePlaylistInput || typeof window === "undefined") return "";
    return buildDesktopHandoffLink(window.location.origin, sourcePlaylistInput);
  }, [sourcePlaylistInput]);

  const copyDesktopLink = async () => {
    if (!desktopLink) return;
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    try {
      await navigator.clipboard.writeText(desktopLink);
      setFeedback({ link: desktopLink, copied: true });
      copiedTimer.current = setTimeout(() => setFeedback(null), 2000);
    } catch {
      setFeedback({ link: desktopLink, copied: false });
    }
  };

  const current = feedback?.link === desktopLink ? feedback : null;
  const emailHref = `mailto:?subject=${encodeURIComponent(tr("Playlist Shopper desktop link"))}&body=${encodeURIComponent(tr("Open this playlist on your computer:") + "\n" + desktopLink)}`;

  if (!sourcePlaylistInput || !desktopLink) return null;

  return (
    <aside className="min-w-0 md:hidden">
      <details className="rounded-lg border border-white/15 px-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-foreground">
          {tr("Continue on your computer")}
        </summary>
        <div className="space-y-2">
          <p className="text-sm leading-6 text-slate-200">
            {tr(
              "Only the playlist link is shared. XML, results and Buy Later stay on this device.",
            )}
          </p>
        </div>
        <div className="my-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyDesktopLink}
            className="min-h-11 rounded-md bg-white px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-slate-200"
          >
            {current?.copied ? tr("Copied") : tr("Copy desktop link")}
          </button>
          <a
            href={emailHref}
            className="inline-flex min-h-11 items-center rounded-md border border-white/20 px-3 py-2 text-sm font-medium text-slate-100 hover:border-white/40"
          >
            {tr("Email to myself")}
          </a>
        </div>
        {current && !current.copied && (
          <label className="mb-3 block text-sm text-secondary">
            <span role="status">
              {tr("Copy unavailable. Select and copy this link.")}
            </span>
            <input
              className="mt-2 block min-h-11 w-full rounded-md bg-surface px-2 text-base"
              readOnly
              value={desktopLink}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        )}
      </details>
    </aside>
  );
}
