"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { playlistFromSearchParams } from "@/lib/utils/desktopHandoff";

export default function PlaylistQueryPrefill({
  ready = true,
  onPrefill,
  setPlaylistUrlInput,
}: {
  ready?: boolean;
  onPrefill?: () => void;
  setPlaylistUrlInput: (value: string) => void;
}) {
  const searchParams = useSearchParams();
  const applied = useRef(false);

  useEffect(() => {
    if (!ready || applied.current) return;
    applied.current = true;

    const playlist = playlistFromSearchParams(searchParams);
    if (playlist) {
      setPlaylistUrlInput(playlist);
      onPrefill?.();
    }
  }, [ready, onPrefill, searchParams, setPlaylistUrlInput]);

  return null;
}
