import type { ResultState } from "../types";
import { normalizeStoredResults, saveAnalysisHistory } from "./analysisHistory";
import { STORAGE_KEYS } from "./keys";

type Entries = [string, ResultState][];
const key = STORAGE_KEYS.history;
export const historySignal = key + "-revision";
const storeName = "playlists";

function transact<T>(
  run: (store: IDBObjectStore, done: (result: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("playlist-shopper-history", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(storeName, "readwrite");
        let result: T;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () =>
          reject(tx.error ?? new Error("History transaction aborted"));
        try {
          run(tx.objectStore(storeName), (value) => {
            result = value;
          });
        } catch (error) {
          tx.abort();
          reject(error);
        }
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
function readLegacy(): Entries {
  const raw = localStorage.getItem(key);
  if (raw === null) return [];
  const rows = normalizeStoredResults(JSON.parse(raw));
  if (!rows) throw new Error("Invalid saved history");
  return rows;
}
function record([url, { tracks, ...summary }]: Entries[number]) {
  return { url, tracks, summary };
}
function notify(revision: string) {
  localStorage.removeItem(key);
  // IndexedDB has committed. A full localStorage must not make the caller
  // retry completed work. Stale writers still fail the revision check.
  try {
    localStorage.setItem(historySignal, revision);
  } catch {
    // Cross-tab notification is best effort.
  }
}

// One instance per mounted analyzer. Compare revisions inside the write transaction
// so a stale tab cannot undo another tab's edits or reset.
export class HistoryStore {
  private revision: string | null = null;
  private previous = new Map<string, ResultState>();
  private queue = Promise.resolve();
  private serial<T>(task: () => Promise<T>) {
    const next = this.queue.then(task);
    this.queue = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  load(): Entries | Promise<Entries> {
    if (typeof indexedDB === "undefined") return readLegacy();
    return this.serial(async () => {
      const { entries, revision, migrated } = await transact<{
        entries: Entries;
        revision: string | null;
        migrated: boolean;
      }>((store, done) => {
        const request = store.getAll();
        request.onsuccess = () => {
          try {
            const meta = request.result.find((row) => row?.order);
            if (!meta) {
              if (request.result.length) throw new Error();
              const entries = readLegacy();
              const revision = entries.length ? crypto.randomUUID() : null;
              if (revision) {
                for (const entry of entries) store.put(record(entry), entry[0]);
                store.put({ revision, order: entries.map(([url]) => url) }, 0);
              }
              done({ entries, revision, migrated: !!revision });
              return;
            }
            const rows = new Map(
              request.result
                .filter((row) => row !== meta)
                .map((row) => [row.url, row]),
            );
            if (
              typeof meta.revision !== "string" ||
              !Array.isArray(meta.order) ||
              new Set(meta.order).size !== meta.order.length ||
              rows.size !== meta.order.length
            )
              throw new Error();
            const entries = normalizeStoredResults({
              version: 3,
              results: meta.order.map((url: string) => rows.get(url)),
            });
            if (!entries) throw new Error();
            done({ entries, revision: meta.revision, migrated: false });
          } catch {
            store.transaction.abort();
          }
        };
      });
      this.revision = revision;
      this.previous = new Map(entries);
      if (migrated) notify(revision!);
      return entries;
    });
  }
  save(entries: Entries, reset = false): Promise<void> | void {
    if (typeof indexedDB === "undefined") {
      saveAnalysisHistory(entries);
      return;
    }
    return this.serial(async () => {
      const next = new Map(entries);
      const order = [...next.keys()];
      const before = [...this.previous.keys()];
      if (
        !reset &&
        before.length === order.length &&
        order.every(
          (url, i) =>
            before[i] === url && this.previous.get(url) === next.get(url),
        )
      )
        return;
      const revision = crypto.randomUUID();
      await transact<void>((store, done) => {
        const request = store.get(0);
        request.onsuccess = () => {
          try {
            if (reset) store.clear();
            else {
              if ((request.result?.revision ?? null) !== this.revision)
                throw new Error();
              for (const url of before) if (!next.has(url)) store.delete(url);
              for (const entry of entries)
                if (this.previous.get(entry[0]) !== entry[1])
                  store.put(record(entry), entry[0]);
            }
            store.put({ revision, order }, 0);
            done();
          } catch {
            store.transaction.abort();
          }
        };
      });
      this.revision = revision;
      this.previous = next;
      notify(revision);
    });
  }
  clear() {
    return this.save([], true);
  }
}
