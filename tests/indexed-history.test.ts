import { afterEach, expect, it, vi } from "vitest";
import { HistoryStore, historySignal } from "@/lib/storage/indexedHistory";
import { STORAGE_KEYS } from "@/lib/storage/keys";
import { serializeAnalysisHistory } from "@/lib/storage/analysisHistory";
import type { ResultState } from "@/lib/types";

// Minimal transaction double: stage structured clones and publish only at commit.
function database() {
  let rows = new Map<string | number, unknown>();
  const writes: string[] = [];
  let fail = false;
  vi.stubGlobal("indexedDB", {
    open() {
      const db = {
        close() {},
        transaction() {
          const staged = new Map(rows);
          let aborted = false;
          function read(result: unknown) {
            const req = {
              result: structuredClone(result),
              onsuccess: () => {},
            };
            queueMicrotask(() => {
              req.onsuccess();
              if (aborted || fail) tx.onabort();
              else {
                rows = staged;
                tx.oncomplete();
              }
            });
            return req;
          }
          const tx = {
            onabort: () => {},
            oncomplete: () => {},
            abort() {
              aborted = true;
            },
            objectStore() {
              return {
                transaction: tx,
                getAll: () => read([...staged.values()]),
                get: (k: number) => read(staged.get(k)),
                clear: () => staged.clear(),
                delete: (k: string) => staged.delete(k),
                put(value: unknown, k: string | number) {
                  if (typeof k === "string") writes.push(k);
                  staged.set(k, structuredClone(value));
                },
              };
            },
          };
          return tx;
        },
      };
      const request = { result: db, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  return {
    writes,
    failCommit(value = true) {
      fail = value;
    },
  };
}
function entry(url: string, count = 1): [string, ResultState] {
  const tracks = Array.from({ length: count }, (_, index) => ({
    index,
    title: "Track " + index + "x".repeat(160),
    artist: "DJ",
    album: "Set",
    stores: {},
  }));
  return [
    url,
    {
      title: url,
      total: count,
      playlistUrl: url,
      tracks,
    } as unknown as ResultState,
  ];
}
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});
it("migrates legacy results, stores only changed playlists and restores 16500 tracks", async () => {
  const db = database();
  localStorage.setItem(
    STORAGE_KEYS.history,
    serializeAnalysisHistory([entry("old")]),
  );
  const history = new HistoryStore();
  const old = await history.load();
  expect(localStorage.getItem(STORAGE_KEYS.history)).toBeNull();
  const entries = [entry("a", 8250), entry("b", 8250), ...old];
  expect(() => serializeAnalysisHistory(entries)).toThrow(/2 MB/);
  await history.save(entries);
  expect(db.writes).toEqual(["old", "a", "b"]);
  const restored = await new HistoryStore().load();
  expect(restored.map(([url, r]) => [url, r.tracks.length])).toEqual([
    ["a", 8250],
    ["b", 8250],
    ["old", 1],
  ]);
  expect(restored[1][1].tracks[8249].title).toContain("8249");
});
it("keeps the source if migration aborts", async () => {
  database().failCommit();
  const raw = serializeAnalysisHistory([entry("old")]);
  localStorage.setItem(STORAGE_KEYS.history, raw);
  await expect(new HistoryStore().load()).rejects.toThrow();
  expect(localStorage.getItem(STORAGE_KEYS.history)).toBe(raw);
});
it("prevents stale tabs from restoring deleted data", async () => {
  database();
  const tab = new HistoryStore();
  await tab.load();
  await tab.save([entry("old")]);
  await new HistoryStore().clear();
  await expect(tab.save([entry("old"), entry("new")])).rejects.toThrow();
  expect(await new HistoryStore().load()).toEqual([]);
});
it("orders pending saves before a reset and preserves a later fresh save", async () => {
  database();
  const tab = new HistoryStore();
  await tab.load();
  const first = tab.save([entry("old")]);
  const reset = tab.clear();
  const last = tab.save([entry("fresh")]);
  await Promise.all([first, reset, last]);
  expect((await new HistoryStore().load()).map(([url]) => url)).toEqual([
    "fresh",
  ]);
});

it("keeps committed history usable if the tab signal exceeds quota", async () => {
  database();
  localStorage.setItem(
    STORAGE_KEYS.history,
    serializeAnalysisHistory([entry("old")]),
  );
  const original = Storage.prototype.setItem;
  function write(this: Storage, key: string, value: string) {
    if (key === historySignal) {
      throw new DOMException("Full", "QuotaExceededError");
    }
    original.call(this, key, value);
  }
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(write);
  try {
    const tab = new HistoryStore();
    const old = await tab.load();
    expect(old[0][0]).toBe("old");
    await tab.save([entry("new"), ...old]);
    const other = new HistoryStore();
    expect((await other.load()).map(([url]) => url)).toEqual(["new", "old"]);
    await other.clear();
    expect(await new HistoryStore().load()).toEqual([]);
    await expect(tab.save([entry("stale")])).rejects.toThrow();
    expect(spy).toHaveBeenCalledWith(historySignal, expect.any(String));
  } finally {
    spy.mockRestore();
  }
});

it("still rejects failed history commits and retains the last save", async () => {
  const db = database();
  const tab = new HistoryStore();
  await tab.load();
  await tab.save([entry("kept")]);
  db.failCommit();
  await expect(tab.save([entry("lost")])).rejects.toThrow();
  db.failCommit(false);
  const restored = await new HistoryStore().load();
  expect(restored.map(([url]) => url)).toEqual(["kept"]);
});
