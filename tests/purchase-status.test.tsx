import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BuyLaterPanel from "@/app/components/BuyLaterPanel";
import { purchaseStatusOf } from "@/lib/domain/purchaseStatus";
import { translate } from "@/lib/i18n/LanguageProvider";
import { useBuyQueue } from "@/lib/state/useBuyQueue";
import type { PlaylistRow } from "@/lib/types";

const STORAGE_KEY = "playlist-shopper-buy-queue";
const track = {
  index: 1,
  title: "Song",
  artist: "Artist",
  album: "Album",
  stores: {},
  owned: false,
} as PlaylistRow;
const other = {
  ...track,
  title: "Other song",
  artist: "Other artist",
} as PlaylistRow;
const link = {
  name: "Beatport",
  url: "https://www.beatport.com/search?q=song",
};
const context = {
  checkedAt: "2026-11-23T10:00:00.000Z",
  xmlFilename: "collection.xml",
  rulesVersion: 5,
  libraryFingerprint: "one",
};
const legacyItem = {
  id: "legacy",
  title: "Song",
  artist: "Artist",
  album: "Album",
  buyUrl: link.url,
  buyStore: "Beatport",
  addedAt: 10,
};

function stored() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Array<
    Record<string, unknown>
  >;
}

let queue: ReturnType<typeof useBuyQueue>;
function QueueHarness() {
  const value = useBuyQueue();
  useEffect(() => {
    queue = value;
  }, [value]);
  return null;
}

async function flush() {
  await act(async () => {
    await vi.runOnlyPendingTimersAsync();
  });
}

describe("purchase status persistence", () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    localStorage.clear();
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

  async function mount() {
    await act(async () => {
      root.render(<QueueHarness />);
    });
    await flush();
    await flush();
  }

  it("reads a saved item without a status as planned and leaves that record intact", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([legacyItem]));
    await mount();
    expect(queue.storageWarning).toBeNull();
    expect(queue.items).toHaveLength(1);
    expect(queue.items[0].purchaseStatus).toBeUndefined();
    expect(purchaseStatusOf(queue.items[0])).toBe("planned");
    expect(stored()[0]).toMatchObject({
      title: "Song",
      buyUrl: link.url,
    });
    expect(stored()[0].purchaseStatus).toBeUndefined();
  });

  it("keeps each status across a reload and can return to planned", async () => {
    await mount();
    act(() => queue.addTrack(track, link, context));
    await flush();
    const id = queue.items[0].id;
    for (const status of ["purchased", "held", "planned"] as const) {
      act(() => queue.setPurchaseStatus(id, status));
      await flush();
      expect(stored()[0].purchaseStatus).toBe(status);
      act(() => root.unmount());
      root = createRoot(container);
      await mount();
      expect(queue.items[0].purchaseStatus).toBe(status);
      expect(queue.items[0].evidence).toMatchObject({
        owned: false,
        libraryFingerprint: "one",
      });
      expect(stored()[0].evidence).not.toHaveProperty("purchaseStatus");
    }
  });

  it("does not duplicate or reset a purchased recording when it is added again", async () => {
    await mount();
    act(() => queue.addTrack(track, link, context));
    await flush();
    const id = queue.items[0].id;
    const addedAt = queue.items[0].addedAt;
    act(() => queue.setPurchaseStatus(id, "purchased"));
    await flush();
    let added = true;
    act(() => {
      added =
        queue.addTracks([{ track, buyLink: link }], {
          ...context,
          libraryFingerprint: "rechecked",
          checkedAt: "2026-12-01T00:00:00.000Z",
        }) > 0;
    });
    await flush();
    expect(added).toBe(false);
    expect(queue.items).toHaveLength(1);
    expect(queue.items[0].purchaseStatus).toBe("purchased");
    expect(queue.items[0].addedAt).toBe(addedAt);
    expect(queue.items[0].evidence?.libraryFingerprint).toBe("one");
    expect(stored()[0].purchaseStatus).toBe("purchased");
  });

  it("leaves the previous saved list in place when a status change cannot be stored", async () => {
    await mount();
    act(() => queue.addTrack(track, link));
    await flush();
    const raw = localStorage.getItem(STORAGE_KEY);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    act(() => queue.setPurchaseStatus(queue.items[0].id, "purchased"));
    await flush();
    expect(queue.items[0].purchaseStatus).toBe("purchased");
    expect(queue.storageWarning).toContain("storage failed");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("keeps a track when its stored status is not one of the three states", async () => {
    const raw = JSON.stringify([{ ...legacyItem, purchaseStatus: "bought" }]);
    localStorage.setItem(STORAGE_KEY, raw);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    await mount();
    expect(queue.items).toHaveLength(1);
    expect(purchaseStatusOf(queue.items[0])).toBe("planned");
    expect(queue.items[0].title).toBe("Song");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(queue.storageWarning).not.toContain("could not be read");
  });

  it("stores a corrected planned status when an unknown status can be saved", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ ...legacyItem, purchaseStatus: null }]),
    );
    await mount();
    expect(queue.items).toHaveLength(1);
    expect(stored()).toHaveLength(1);
    expect(stored()[0].purchaseStatus).toBe("planned");
    expect(stored()[0].title).toBe("Song");
    expect(stored()[0].buyUrl).toBe(link.url);
  });

  it("restores the purchase status when a removal is undone", async () => {
    await mount();
    act(() => queue.addTrack(track, link));
    await flush();
    act(() => queue.setPurchaseStatus(queue.items[0].id, "held"));
    await flush();
    act(() => queue.removeItem(queue.items[0].id));
    await flush();
    act(() => queue.undoRemove());
    await flush();
    expect(queue.items[0].purchaseStatus).toBe("held");
    expect(stored()[0].purchaseStatus).toBe("held");
  });
});

describe("purchase status controls", () => {
  let root: Root;
  let host: HTMLDivElement;
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  function buttonNamed(name: string) {
    const button = [...host.querySelectorAll("button")].find((item) =>
      item.textContent?.includes(name),
    );
    expect(button).toBeTruthy();
    return button!;
  }

  it("filters the list by status and shows a count for each state", async () => {
    function Harness() {
      const [items, setItems] = useState([
        { ...legacyItem, id: "song", purchaseStatus: "planned" as const },
        {
          ...legacyItem,
          id: "other",
          title: other.title,
          artist: other.artist,
          purchaseStatus: "purchased" as const,
        },
      ]);
      return (
        <BuyLaterPanel
          items={items}
          onRemove={() => {}}
          onSetPurchaseStatus={(id, status) =>
            setItems((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, purchaseStatus: status } : item,
              ),
            )
          }
        />
      );
    }
    await act(async () => {
      root.render(<Harness />);
    });
    expect(buttonNamed("All").textContent).toContain("2");
    expect(buttonNamed("Planned purchase").textContent).toContain("1");
    expect(buttonNamed("Purchased").textContent).toContain("1");
    expect(buttonNamed("On hold").textContent).toContain("0");
    await act(async () => buttonNamed("Purchased").click());
    expect(host.textContent).toContain(other.title);
    expect(host.textContent).not.toContain("Song");
    await act(async () => buttonNamed("On hold").click());
    expect(host.textContent).toContain("No tracks with this purchase status.");
    await act(async () => buttonNamed("All").click());
    const select = [...host.querySelectorAll("select")].find(
      (item) => item.value === "purchased",
    )!;
    await act(async () => {
      select.value = "held";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(buttonNamed("On hold").textContent).toContain("1");
    expect(buttonNamed("Purchased").textContent).toContain("0");
    await act(async () => {
      const held = [...host.querySelectorAll("select")].find(
        (item) => item.value === "held",
      )!;
      held.value = "planned";
      held.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(buttonNamed("Planned purchase").textContent).toContain("2");
  });

  it("does not mark a track purchased when its store link is opened", async () => {
    const changes: string[] = [];
    await act(async () => {
      root.render(
        <BuyLaterPanel
          items={[{ ...legacyItem, id: "song" }]}
          onRemove={() => {}}
          onSetPurchaseStatus={(_id, status) => changes.push(status)}
        />,
      );
    });
    const anchor = host.querySelector<HTMLAnchorElement>(
      'a[href*="beatport"]',
    )!;
    anchor.addEventListener("click", (event) => event.preventDefault());
    await act(async () => anchor.click());
    expect(changes).toEqual([]);
    expect(host.querySelector("select")!.value).toBe("planned");
  });

  it("keeps purchase status independent from XML evidence and a manual decision", async () => {
    const evidence = {
      owned: false,
      ownedReason: "version_mismatch",
      libraryMatch: {
        status: "review" as const,
        reason: "version_mismatch",
      },
      reviewDecision: {
        action: "different_version" as const,
        updatedAt: "2026-11-23T10:00:00.000Z",
      },
      checkedAt: "2026-11-23T10:00:00.000Z",
      xmlFilename: "collection.xml",
      rulesVersion: 5,
      libraryFingerprint: "one",
    };
    const currentEvidence = {
      ...evidence,
      owned: true,
      ownedReason: "isrc",
      libraryMatch: { status: "matched" as const, reason: "isrc" },
      reviewDecision: undefined,
      checkedAt: "2026-12-01T00:00:00.000Z",
      libraryFingerprint: "rechecked",
    };
    await act(async () => {
      root.render(
        <BuyLaterPanel
          items={[
            {
              ...legacyItem,
              id: "song",
              purchaseStatus: "purchased",
              evidence,
              currentEvidence,
            },
          ]}
          onRemove={() => {}}
        />,
      );
    });
    expect(host.textContent).toContain("Matches XML");
    expect(host.textContent).toContain("A newer matching result is shown");
    expect(host.querySelector("select")!.value).toBe("purchased");
  });

  it("translates the three purchase statuses", () => {
    expect(translate("ja", "Planned purchase")).toBe("購入予定");
    expect(translate("ja", "Purchased")).toBe("購入済み");
    expect(translate("ja", "On hold")).toBe("保留");
    expect(translate("ja", "Purchase status")).toBe("購入状態");
    expect(translate("en", "Planned purchase")).toBe("Planned purchase");
  });
});
