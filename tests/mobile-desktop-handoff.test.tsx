import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import MobileDesktopHandoff from "@/app/components/MobileDesktopHandoff";
import PlaylistQueryPrefill from "@/app/components/PlaylistQueryPrefill";

const navigation = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => navigation.searchParams,
}));

const playlistId = "588N4Kt4446o660ARpswUD";

function PrefillHarness() {
  const [value, setValue] = useState("");
  return (
    <>
      <PlaylistQueryPrefill setPlaylistUrlInput={setValue} />
      <textarea aria-label="Playlist" value={value} readOnly />
    </>
  );
}

describe("mobile desktop handoff", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    navigation.searchParams = new URLSearchParams();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  function mockClipboard() {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    return writeText;
  }

  async function clickCopy() {
    const copyButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Copy desktop link",
    );
    await act(async () => copyButton?.click());
    return copyButton;
  }

  test.each([
    playlistId,
    `https://open.spotify.com/playlist/${playlistId}?si=handoff`,
    `spotify:playlist:${playlistId}`,
  ])(
    "prefills the playlist input from an encoded query value: %s",
    async (value) => {
      navigation.searchParams = new URLSearchParams(
        `playlist=${encodeURIComponent(value)}`,
      );

      await act(async () => root.render(<PrefillHarness />));

      expect(
        (container.querySelector("textarea") as HTMLTextAreaElement).value,
      ).toBe(value);
    },
  );

  test("leaves the existing desktop input empty without a playlist query", async () => {
    await act(async () => root.render(<PrefillHarness />));

    expect(
      (container.querySelector("textarea") as HTMLTextAreaElement).value,
    ).toBe("");
  });

  test("does not render the handoff panel before a valid playlist exists", async () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 390,
    });

    await act(async () =>
      root.render(<MobileDesktopHandoff playlistInput="" />),
    );

    const panel = container.querySelector("aside");
    expect(panel).toBeNull();
    expect(container.textContent).not.toContain("Continue on your computer");
  });

  test("uses handoff input before the main playlist input", async () => {
    const writeText = mockClipboard();
    const handoffInput = `spotify:playlist:${playlistId}`;
    await act(async () =>
      root.render(
        <MobileDesktopHandoff
          handoffInput={handoffInput}
          playlistInput="0jKqvXbsroCPdccFmORnPz"
        />,
      ),
    );

    const copyButton = await clickCopy();

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}?playlist=${playlistId}`,
    );
    expect(copyButton?.textContent).toBe("Copied");
  });

  test("falls back to the main playlist input", async () => {
    const writeText = mockClipboard();
    const playlistInput = `https://open.spotify.com/playlist/${playlistId}?si=abc`;
    await act(async () =>
      root.render(<MobileDesktopHandoff playlistInput={playlistInput} />),
    );

    await clickCopy();

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}?playlist=${playlistId}`,
    );
  });

  test("falls back to the current analyzed playlist source", async () => {
    const writeText = mockClipboard();
    const activePlaylistInput = `https://open.spotify.com/playlist/${playlistId}?si=analyzed`;
    await act(async () =>
      root.render(
        <MobileDesktopHandoff
          playlistInput=""
          activePlaylistInput={activePlaylistInput}
        />,
      ),
    );

    expect(container.textContent).not.toContain(
      "Paste a playlist first to create your desktop link.",
    );
    await clickCopy();
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}?playlist=${playlistId}`,
    );
  });

  test("uses the resolved desktop link for Email to myself", async () => {
    const activePlaylistInput = `spotify:playlist:${playlistId}`;
    await act(async () =>
      root.render(
        <MobileDesktopHandoff
          playlistInput=""
          activePlaylistInput={activePlaylistInput}
        />,
      ),
    );

    const emailLink = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent === "Email to myself",
    );
    const desktopLink = `${window.location.origin}?playlist=${playlistId}`;
    expect(decodeURIComponent(emailLink?.getAttribute("href") ?? "")).toContain(
      desktopLink,
    );
  });

  test.each([
    [
      playlistId,
      [`https://open.spotify.com/playlist/${playlistId}`],
      `https://open.spotify.com/playlist/${playlistId}`,
    ],
    [playlistId, [`spotify:playlist:${playlistId}`, playlistId], playlistId],
    [`spotify:playlist:${playlistId}`, [playlistId], playlistId],
    [
      playlistId,
      [playlistId.toLowerCase(), "0jKqvXbsroCPdccFmORnPz"],
      playlistId,
    ],
  ] as const)(
    "uses the original local tab key for %s after history loads",
    async (incoming, keys, expected) => {
      navigation.searchParams.set("playlist", incoming);
      const setValue = vi.fn();
      await act(async () =>
        root.render(
          <PlaylistQueryPrefill ready={false} setPlaylistUrlInput={setValue} />,
        ),
      );
      expect(setValue).not.toHaveBeenCalled();
      await act(async () =>
        root.render(
          <PlaylistQueryPrefill
            ready
            savedKeys={keys}
            setPlaylistUrlInput={setValue}
          />,
        ),
      );
      expect(setValue).toHaveBeenCalledExactlyOnceWith(expected);
    },
  );

  test("opens a received link once after restoring the saved view", async () => {
    navigation.searchParams.set("playlist", playlistId);
    const open = vi.fn(),
      setValue = vi.fn();
    const render = (ready: boolean) =>
      act(async () =>
        root.render(
          <PlaylistQueryPrefill
            ready={ready}
            onPrefill={open}
            setPlaylistUrlInput={setValue}
          />,
        ),
      );
    await render(false);
    expect(setValue).not.toHaveBeenCalled();
    await render(true);
    await render(true);
    expect(setValue).toHaveBeenCalledExactlyOnceWith(playlistId);
    expect(open).toHaveBeenCalledTimes(1);
  });

  test.each([
    "invalid",
    `https://open.spotify.com/playlist/${playlistId}?si=a\nhttps://open.spotify.com/playlist/${playlistId}`,
    `https://open.spotify.com/track/${playlistId}`,
  ])("does not share a stale result when editing %s", async (value) => {
    await act(async () =>
      root.render(
        <MobileDesktopHandoff
          playlistInput={value}
          activePlaylistId={playlistId}
        />,
      ),
    );
    expect(container.querySelector("aside")).toBeNull();
  });

  test("allows manual copy on rejection and clears feedback for a different playlist", async () => {
    mockClipboard().mockRejectedValue(new Error("permission denied"));
    const render = (id: string) =>
      act(async () =>
        root.render(
          <MobileDesktopHandoff playlistInput="" activePlaylistId={id} />,
        ),
      );
    await render(playlistId);
    await clickCopy();
    expect(container.querySelector("input")?.value).toBe(
      `${window.location.origin}?playlist=${playlistId}`,
    );
    await render("0jKqvXbsroCPdccFmORnPz");
    expect(container.querySelector("input")).toBeNull();
    expect(container.querySelector("a")?.href).not.toContain(playlistId);
  });

  test("renders nothing when every playlist source is missing", async () => {
    await act(async () =>
      root.render(
        <MobileDesktopHandoff
          playlistInput=""
          activePlaylistInput=""
          queryPlaylist=""
        />,
      ),
    );

    expect(container.querySelector("aside")).toBeNull();
    expect(container.textContent).toBe("");
  });
});
