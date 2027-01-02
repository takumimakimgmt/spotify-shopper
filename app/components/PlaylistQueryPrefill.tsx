"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
  playlistFromSearchParams,
  resolveHandoffInput,
} from "@/lib/utils/desktopHandoff";

export default function PlaylistQueryPrefill({
  ready = true,
  savedKeys = [],
  onPrefill,
  setPlaylistUrlInput,
}: {
  ready?: boolean;
  savedKeys?: readonly string[];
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
      setPlaylistUrlInput(resolveHandoffInput(playlist, savedKeys));
      onPrefill?.();
    }
  }, [ready, savedKeys, onPrefill, searchParams, setPlaylistUrlInput]);

  return null;
}
