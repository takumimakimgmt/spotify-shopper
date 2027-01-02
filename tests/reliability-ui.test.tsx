import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { useBuyQueue } from "@/lib/state/useBuyQueue";
import ResultsFilterBar from "@/app/components/ResultsFilterBar";
import { useFiltersState } from "@/lib/state/useFiltersState";
import ResultsTable from "@/app/components/ResultsTable";
import { isBrowseOnly } from "@/lib/domain/libraryMatch";
import SidePanels from "@/app/components/SidePanels";
import type { PlaylistRow, ResultState } from "@/lib/types";

const track = {
  index: 1,
  title: "Song",
  artist: "Artist",
  album: "Album",
  stores: {},
  owned: false,
} as PlaylistRow;
let queue: ReturnType<typeof useBuyQueue>;
function QueueHarness() {
  const value = useBuyQueue();
  useEffect(() => {
    queue = value;
  }, [value]);
  return null;
}

describe("persistent purchase queue and XML actions", () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  it("shows skipped entries independently of the XML filter, including all-skipped playlists", () => {
    function Summary({ result }: { result: ResultState }) {
      const filters = useFiltersState();
      return (
        <ResultsFilterBar
          result={result}
          filters={{
            ...filters,
            categoryFilter: "toBuy",
            searchQuery: "no matches",
          }}
          queue={null}
        />
      );
    }
    const result: ResultState = {
      title: "P",
      total: 1,
      tracks: [track],
      playlistUrl: "u",
      analyzedAt: 0,
      hasRekordboxData: true,
      meta: {
        source_track_count: 4,
        skipped_local_count: 1,
        skipped_unavailable_count: 2,
      },
    };
    const render = (value: ResultState) =>
      act(() => root.render(<Summary result={value} />));
    render(result);
    expect(container.textContent).toContain(
      "Loaded 1 of 4 Spotify entries. Skipped 3.",
    );
    expect(container.textContent).toContain(
      "Local files: 1 · Unavailable or unsupported: 2",
    );
    render({
      ...result,
      tracks: [],
      total: 0,
      meta: { source_track_count: 3, skipped_track_count: 3 },
    });
    expect(container.textContent).toContain(
      "Loaded 0 of 3 Spotify entries. Skipped 3.",
    );
    render({ ...result, meta: { source_track_count: 1 } });
    expect(container.textContent).not.toContain("Skipped");
    render({ ...result, meta: undefined });
    expect(container.textContent).not.toContain("Skipped");
    render({ ...result, tracks: [] });
    expect(container.textContent).not.toContain("Skipped");
  });

  it("offers XML help and search before matching and restores the categories after matching", () => {
    function FirstResults({ result }: { result: ResultState }) {
      const filters = useFiltersState();
      return (
        <>
          <ResultsFilterBar
            result={result}
            filters={filters}
            browseOnly={isBrowseOnly(result)}
            queue={<button>Saved list</button>}
          />
          <SidePanels
            currentResult={result}
            displayedTracks={result.tracks}
            ownedCount={0}
            toBuyCount={0}
            unknownCount={1}
            rekordboxFile={null}
            applySnapshotWithXml={vi.fn()}
            handleExportCSV={() => {}}
          />
        </>
      );
    }
    const result = {
      title: "P",
      total: 1,
      tracks: [{ ...track, owned: null }],
      playlistUrl: "u",
      analyzedAt: 0,
      hasRekordboxData: false,
    } as ResultState;
    act(() => root.render(<FirstResults result={result} />));
    expect(
      container.querySelector('[aria-label="Track status filter"]'),
    ).toBeNull();
    expect(container.querySelector('input[type="search"]')).not.toBeNull();
    expect(container.textContent).toContain("Saved list");
    expect(container.textContent).toContain("Search Beatport or Bandcamp now");
    const help = Array.from(container.querySelectorAll("summary")).find(
      (el) => el.textContent === "XML help and limitations",
    )!;
    act(() => help.click());
    expect(help.closest("details")?.open).toBe(true);
    expect(help.closest("details")?.textContent).toContain(
      "How to export your rekordbox XML",
    );
    act(() =>
      root.render(
        <FirstResults
          result={{ ...result, hasRekordboxData: true, tracks: [track] }}
        />,
      ),
    );
    expect(
      container.querySelectorAll('[aria-label="Track status filter"] button'),
    ).toHaveLength(5);
    expect(container.textContent).not.toContain(
      "Search Beatport or Bandcamp now",
    );
  });
  it("keeps store search visible without per-track save prompts until XML is checked", () => {
    const unchecked = {
      ...track,
      owned: null,
      spotifyUrl: "https://open.spotify.com/track/example",
    } as PlaylistRow;
    const render = (tracks: PlaylistRow[], hasRekordboxData: boolean) => {
      const result = { tracks, hasRekordboxData };
      act(() =>
        root.render(
          <ResultsTable
            currentResult={result}
            displayedTracks={tracks}
            browseOnly={isBrowseOnly(result)}
            onSaveBatch={() => {}}
          />,
        ),
      );
    };
    render([unchecked], false);
    expect(container.textContent).toContain("Search Beatport");
    expect(container.textContent).not.toContain("Add XML to save");
    expect(container.textContent).not.toContain("Add to Buy Later");
    expect(container.querySelectorAll("th")).toHaveLength(2);
    expect(container.textContent).not.toContain("Matching details");
    expect(
      container.querySelectorAll(
        'a[href="https://open.spotify.com/track/example"]',
      ),
    ).toHaveLength(2);
    expect(
      container.querySelectorAll('button[aria-label="Review Song"]'),
    ).toHaveLength(0);
    render([unchecked], true);
    expect(container.querySelectorAll("th")).toHaveLength(3);
    expect(container.textContent).toContain("Matching details");
    render([unchecked, track], false);
    expect(container.textContent).toContain("Add to Buy Later");
    expect(container.querySelectorAll("th")).toHaveLength(3);
  });
  it("surfaces failed persistent saves and permits retry without losing page items", async () => {
    vi.useFakeTimers();
    const storage = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("Full", "QuotaExceededError");
      });
    await act(async () => {
      root.render(<QueueHarness />);
    });
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    await act(async () => {
      queue.addTrack(track, {
        name: "Beatport",
        url: "https://beatport.com/search?q=song",
      });
    });
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    expect(queue.items).toHaveLength(1);
    expect(queue.storageWarning).toContain("storage failed");
    storage.mockRestore();
    act(() => queue.retrySave());
    expect(queue.storageWarning).toBeNull();
    expect(
      JSON.parse(localStorage.getItem("playlist-shopper-buy-queue")!),
    ).toHaveLength(1);
  });
  it("does not overwrite unreadable existing storage", async () => {
    vi.useFakeTimers();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    const write = vi.spyOn(Storage.prototype, "setItem");
    await act(async () => {
      root.render(<QueueHarness />);
    });
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    expect(queue.storageWarning).toContain("could not be read");
    expect(write).not.toHaveBeenCalled();
  });
  it.each(["{broken", "{}", '[{"id":"partial"}]', ""])(
    "preserves corrupt queue data without silently overwriting it: %s",
    async (raw) => {
      vi.useFakeTimers();
      localStorage.setItem("playlist-shopper-buy-queue", raw);
      const write = vi.spyOn(Storage.prototype, "setItem");
      await act(async () => {
        root.render(<QueueHarness />);
      });
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      expect(queue.storageWarning).toContain(
        "Existing saved data has been kept",
      );
      act(() =>
        queue.addTrack(track, {
          name: "Beatport",
          url: "https://beatport.com",
        }),
      );
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      expect(queue.items).toHaveLength(0);
      expect(write).not.toHaveBeenCalled();
      expect(localStorage.getItem("playlist-shopper-buy-queue")).toBe(raw);
      localStorage.setItem("playlist-shopper-buy-queue", "[]");
      act(() => queue.retrySave());
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      expect(queue.storageWarning).toBeNull();
    },
  );
  it("pauses queue edits when another tab changes saved items", async () => {
    vi.useFakeTimers();
    await act(async () => {
      root.render(<QueueHarness />);
    });
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    act(() =>
      window.dispatchEvent(
        new StorageEvent("storage", { key: "playlist-shopper-buy-queue" }),
      ),
    );
    act(() =>
      queue.addTrack(track, { name: "Beatport", url: "https://beatport.com" }),
    );
    expect(queue.items).toHaveLength(0);
    act(() => queue.retrySave());
    act(() =>
      queue.addTrack(track, { name: "Beatport", url: "https://beatport.com" }),
    );
    expect(queue.items).toHaveLength(1);
  });
  it("uses a keyboard-focusable action and rechecks all tracks despite filters", async () => {
    const tracks = [track, { ...track, index: 2, title: "Other" }];
    const result = {
      title: "P",
      total: 2,
      tracks,
      playlistUrl: "u",
      analyzedAt: 0,
    } as ResultState;
    const apply = vi.fn().mockResolvedValue(undefined);
    await act(async () => {
      root.render(
        <SidePanels
          currentResult={result}
          ownedCount={0}
          toBuyCount={2}
          unknownCount={0}
          displayedTracks={[track]}
          rekordboxFile={null}
          applySnapshotWithXml={apply}
          handleExportCSV={() => {}}
        />,
      );
    });
    const button = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Check all tracks against XML",
    )!;
    expect(button.type).toBe("button");
    expect(button.tabIndex).toBe(0);
    const input = container.querySelector("input[type=file]")!;
    const file = new File(["<DJ_PLAYLISTS/>"], "library.xml", {
      type: "text/xml",
    });
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0]?.slice(0, 3)).toEqual([file, result, tracks]);
    expect(apply.mock.calls[0]?.[3]).toBeInstanceOf(AbortSignal);
    expect(container.textContent).toContain("Checked all 2 tracks.");
  });
  it("cancels an XML check by aborting the worker and keeping saved results", async () => {
    const result = {
      title: "P",
      total: 1,
      tracks: [track],
      playlistUrl: "u",
      analyzedAt: 0,
    } as ResultState;
    const apply = vi.fn(
      (
        _file: File,
        _result: ResultState,
        _tracks: PlaylistRow[],
        signal: AbortSignal,
      ) =>
        new Promise<void>((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    await act(async () => {
      root.render(
        <SidePanels
          currentResult={result}
          ownedCount={0}
          toBuyCount={1}
          unknownCount={0}
          displayedTracks={[track]}
          rekordboxFile={null}
          applySnapshotWithXml={apply}
          handleExportCSV={() => {}}
        />,
      );
    });
    const input = container.querySelector("input[type=file]")!;
    const file = new File(["<DJ_PLAYLISTS/>"], "library.xml", {
      type: "text/xml",
    });
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const cancel = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Cancel",
    );
    expect(cancel?.disabled).toBe(false);
    await act(async () => {
      cancel?.click();
    });
    expect(apply.mock.calls[0]?.[3].aborted).toBe(true);
    expect(container.textContent).toContain(
      "Check cancelled. Saved results were kept.",
    );
    expect(container.textContent).not.toContain("XML apply failed");
    expect(container.textContent).toContain("Check all tracks against XML");
  });
  it("keeps a committed XML check when cancel is clicked during the save", async () => {
    const result = {
      title: "P",
      total: 1,
      tracks: [track],
      playlistUrl: "u",
      analyzedAt: 0,
    } as ResultState;
    let release: () => void = () => {};
    const apply = vi.fn(
      (
        _file: File,
        _result: ResultState,
        _tracks: PlaylistRow[],
        signal: AbortSignal,
        onCommit?: () => void,
      ) =>
        new Promise<void>((resolve) => {
          onCommit?.();
          release = () => {
            expect(signal.aborted).toBe(false);
            resolve();
          };
        }),
    );
    await act(async () => {
      root.render(
        <SidePanels
          currentResult={result}
          ownedCount={0}
          toBuyCount={1}
          unknownCount={0}
          displayedTracks={[track]}
          rekordboxFile={null}
          applySnapshotWithXml={apply}
          handleExportCSV={() => {}}
        />,
      );
    });
    const input = container.querySelector("input[type=file]")!;
    const file = new File(["<DJ_PLAYLISTS/>"], "library.xml", {
      type: "text/xml",
    });
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const cancelButtons = Array.from(
      container.querySelectorAll("button"),
    ).filter((button) => button.textContent === "Cancel");
    expect(cancelButtons.length).toBeGreaterThan(0);
    expect(cancelButtons.every((button) => button.disabled)).toBe(true);
    await act(async () => {
      cancelButtons.forEach((button) => button.click());
    });
    await act(async () => {
      release();
    });
    expect(apply.mock.calls[0]?.[3].aborted).toBe(false);
    expect(container.textContent).toContain("Checked all 1 tracks.");
    expect(container.textContent).not.toContain(
      "Check cancelled. Saved results were kept.",
    );
    expect(container.textContent).not.toContain("XML apply failed");
  });
});
