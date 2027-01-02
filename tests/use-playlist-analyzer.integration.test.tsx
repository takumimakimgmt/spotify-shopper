import { act, type FormEvent, useEffect } from "react";
import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import {
  usePlaylistAnalyzer,
  STORAGE_RESULTS,
} from "@/lib/state/usePlaylistAnalyzer";

const {
  readLibrary,
  deleteSavedRekordboxXmlMock,
  getPlaylistMock,
  getSavedRekordboxXmlMetaMock,
  getSavedRekordboxXmlMock,
  postPlaylistWithRekordboxUploadMock,
  saveRekordboxXmlFileMock,
  matchSnapshotWithXmlMock,
} = vi.hoisted(() => ({
  readLibrary: vi.fn(),
  matchSnapshotWithXmlMock: vi.fn(),
  deleteSavedRekordboxXmlMock: vi.fn(),
  getPlaylistMock: vi.fn(),
  getSavedRekordboxXmlMetaMock: vi.fn(),
  getSavedRekordboxXmlMock: vi.fn(),
  postPlaylistWithRekordboxUploadMock: vi.fn(),
  saveRekordboxXmlFileMock: vi.fn(),
}));

vi.mock("@/lib/rekordbox/browserMatch", () => ({
  readLocalLibrary: readLibrary,
}));

vi.mock("@/lib/api/playlist", () => ({
  getPlaylist: (...args: unknown[]) => getPlaylistMock(...args),
  postPlaylistWithRekordboxUpload: (...args: unknown[]) =>
    postPlaylistWithRekordboxUploadMock(...args),
  matchSnapshotWithXml: (...args: unknown[]) =>
    matchSnapshotWithXmlMock(...args),
}));

vi.mock("@/lib/storage/savedRekordboxXml", () => ({
  deleteSavedRekordboxXml: (...args: unknown[]) =>
    deleteSavedRekordboxXmlMock(...args),
  getSavedRekordboxXml: (...args: unknown[]) =>
    getSavedRekordboxXmlMock(...args),
  getSavedRekordboxXmlMeta: (...args: unknown[]) =>
    getSavedRekordboxXmlMetaMock(...args),
  saveRekordboxXmlFile: (...args: unknown[]) =>
    saveRekordboxXmlFileMock(...args),
}));

type AnalyzerApi = ReturnType<typeof usePlaylistAnalyzer>;

const spotifyPlaylistUrl = "https://open.spotify.com/playlist/abc123";

function playlistResponse(overrides: Record<string, unknown> = {}) {
  return {
    playlist_id: "abc123",
    playlist_name: "My Playlist",
    playlist_url: spotifyPlaylistUrl,
    tracks: [
      {
        title: "Track A",
        artist: "Artist A",
        album: "Album A",
        isrc: "JP1234567890",
        spotify_url: "https://open.spotify.com/track/track-a",
        apple_url: null,
        links: {
          beatport: "https://beatport.example/track-a",
          bandcamp: "",
          itunes: null,
        },
        owned: false,
        owned_reason: null,
        track_key_primary: "isrc:JP1234567890",
        track_key_fallback: "norm:track a|artist a|album a",
        track_key_primary_type: "isrc",
        track_key_version: "v1",
      },
    ],
    meta: {
      cache_hit: true,
      refresh: false,
      blocked_hint: null,
    },
    ...overrides,
  };
}

function Harness(props: { onRender: (api: AnalyzerApi) => void }) {
  const api = usePlaylistAnalyzer();

  useEffect(() => {
    props.onRender(api);
  }, [api, props]);

  return null;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("usePlaylistAnalyzer Spotify flow", () => {
  let container: HTMLDivElement;
  let root: Root;
  let currentApi: AnalyzerApi | null = null;
  let rafSpy: ReturnType<typeof vi.spyOn> | null = null;
  let logSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    currentApi = null;
    readLibrary.mockReset().mockResolvedValue({ fingerprint: "a".repeat(64) });
    getPlaylistMock.mockReset();
    matchSnapshotWithXmlMock.mockReset();
    postPlaylistWithRekordboxUploadMock.mockReset();
    getSavedRekordboxXmlMetaMock.mockReset();
    getSavedRekordboxXmlMock.mockReset();
    saveRekordboxXmlFileMock.mockReset();
    deleteSavedRekordboxXmlMock.mockReset();
    getSavedRekordboxXmlMetaMock.mockResolvedValue(null);
    getSavedRekordboxXmlMock.mockResolvedValue(null);
    saveRekordboxXmlFileMock.mockImplementation((file: File) =>
      Promise.resolve({
        filename: file.name,
        uploadedAt: "2026-06-12T00:00:00.000Z",
        lastModified: file.lastModified,
        size: file.size,
        type: file.type || "text/xml",
      }),
    );
    deleteSavedRekordboxXmlMock.mockResolvedValue(undefined);
    rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(performance.now());
        return 1;
      });
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    rafSpy?.mockRestore();
    logSpy?.mockRestore();
  });

  test.each([401, 404])(
    "preserves unfinished playlists through Spotify login after %i",
    async (status) => {
      const check = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(Response.json({ connected: false }));
      try {
        const urls = [
          spotifyPlaylistUrl,
          ...["a", "b"].map(
            (id) => "https://open.spotify.com/playlist/" + id.repeat(22),
          ),
        ];
        const mount = async () => {
          await act(async () => {
            root.render(
              <Harness onRender={(api) => void (currentApi = api)} />,
            );
          });
        };
        await mount();
        act(() => currentApi!.setSpotifyConnected(true));
        getPlaylistMock
          .mockResolvedValueOnce(playlistResponse())
          .mockRejectedValueOnce({
            status,
            code:
              status === 401
                ? "SPOTIFY_LOGIN_EXPIRED"
                : "SPOTIFY_PLAYLIST_UNAVAILABLE",
            retryable: false,
          })
          .mockResolvedValue(playlistResponse());
        await act(async () => {
          currentApi!.setPlaylistUrlInput(urls.join("\n"));
          await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
        });
        expect(check).toHaveBeenCalledTimes(status === 401 ? 0 : 1);
        expect(currentApi!.needsLogin).toBe(true);
        act(() => root.unmount());
        root = createRoot(container);
        await mount();
        expect(currentApi!.multiResults).toHaveLength(1);
        expect(currentApi!.resumableDraft?.pendingUrls).toEqual(urls.slice(1));
        await act(async () => {
          currentApi!.resumeAnalysis();
        });
        expect(getPlaylistMock).toHaveBeenCalledTimes(2);
        act(() => currentApi!.setSpotifyConnected(true));
        await act(async () => {
          currentApi!.resumeAnalysis();
        });
        expect(getPlaylistMock.mock.calls.map(([arg]) => arg.url)).toEqual([
          ...urls.slice(0, 2),
          ...urls.slice(1),
        ]);
        expect(currentApi!.resumableDraft).toBeNull();
      } finally {
        check.mockRestore();
      }
    },
  );

  test.each([true, false])(
    "ordinary access denial continues when connected=%s",
    async (connected) => {
      const check = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(Response.json({ connected }));
      try {
        await act(async () => {
          root.render(<Harness onRender={(api) => void (currentApi = api)} />);
        });
        act(() => currentApi!.setSpotifyConnected(connected));
        getPlaylistMock
          .mockRejectedValueOnce({
            status: 403,
            code: "SPOTIFY_ACCESS_RESTRICTED",
            retryable: false,
          })
          .mockResolvedValueOnce(playlistResponse());
        await act(async () => {
          currentApi!.setPlaylistUrlInput(
            spotifyPlaylistUrl +
              "\nhttps://open.spotify.com/playlist/1jKqvXbsroCPdccFmORnPz",
          );
          await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
        });
        expect(check).toHaveBeenCalledTimes(connected ? 1 : 0);
        expect(getPlaylistMock).toHaveBeenCalledTimes(2);
        expect(currentApi!.resumableDraft).toBeNull();
      } finally {
        check.mockRestore();
      }
    },
  );

  test.each([429, 503])(
    "%i pauses the batch across reload and retries only unfinished URLs",
    async (status) => {
      vi.useFakeTimers();
      try {
        const urls = [
          spotifyPlaylistUrl,
          ...["a", "b"].map(
            (id) => "https://open.spotify.com/playlist/" + id.repeat(22),
          ),
        ];
        const retryAt = Date.now() + 120000;
        getPlaylistMock
          .mockResolvedValueOnce(playlistResponse())
          .mockRejectedValueOnce({
            status,
            code: status === 429 ? "SPOTIFY_RATE_LIMITED" : undefined,
            retryAt,
          })
          .mockResolvedValue(playlistResponse());
        const mount = async () => {
          await act(async () => {
            root.render(
              <Harness onRender={(api) => void (currentApi = api)} />,
            );
          });
        };
        await mount();
        await act(async () => {
          currentApi!.setPlaylistUrlInput(urls.join("\n"));
          await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
        });
        expect(getPlaylistMock).toHaveBeenCalledTimes(2);
        act(() => root.unmount());
        root = createRoot(container);
        await mount();
        expect(currentApi!.retryAt).toBe(retryAt);
        expect(currentApi!.resumableDraft?.pendingUrls).toEqual(urls.slice(1));
        expect(currentApi!.multiResults).toHaveLength(1);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(119999);
          currentApi!.resumeAnalysis();
          currentApi!.retryFailed();
          await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
        });
        expect(getPlaylistMock).toHaveBeenCalledTimes(2);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1);
        });
        expect(currentApi!.retryAt).toBeNull();
        await act(async () => {
          currentApi!.retryFailed();
        });
        expect(getPlaylistMock.mock.calls.map(([arg]) => arg.url)).toEqual([
          ...urls.slice(0, 2),
          ...urls.slice(1),
        ]);
        expect(currentApi!.resumableDraft).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    },
  );

  test("checkpoints completed playlists and resumes only the unfinished work after remount", async () => {
    const secondUrl =
      "https://open.spotify.com/playlist/1jKqvXbsroCPdccFmORnPz";
    getPlaylistMock
      .mockResolvedValueOnce(playlistResponse())
      .mockImplementationOnce(
        ({ signal }: { signal: AbortSignal }) =>
          new Promise((_, reject) => {
            signal.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true },
            );
          }),
      );
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    let pending!: Promise<void>;
    await act(async () => {
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl + "\n" + secondUrl);
      pending = currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(currentApi!.multiResults).toHaveLength(1);
    expect(currentApi!.resumableDraft?.pendingUrls).toEqual([secondUrl]);
    expect(
      JSON.parse(localStorage.getItem("playlist-shopper-analysis-draft")!)
        .pendingUrls,
    ).toEqual([secondUrl]);
    expect(
      JSON.parse(localStorage.getItem(STORAGE_RESULTS)!).results,
    ).toHaveLength(1);
    await act(async () => {
      root.unmount();
      await pending;
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    expect(currentApi!.multiResults).toHaveLength(1);
    getPlaylistMock.mockResolvedValueOnce(
      playlistResponse({ playlist_url: secondUrl, playlist_id: "second" }),
    );
    await act(async () => {
      currentApi!.resumeAnalysis();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getPlaylistMock).toHaveBeenCalledTimes(3);
    expect(getPlaylistMock.mock.calls[2][0].url).toBe(secondUrl);
    expect(currentApi!.multiResults).toHaveLength(2);
    expect(localStorage.getItem("playlist-shopper-analysis-draft")).toBeNull();
  });

  test("preserves corrupt history and blocks writes until explicitly cleared", async () => {
    localStorage.setItem(STORAGE_RESULTS, "{corrupt");
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    expect(currentApi!.storageWarning).toContain("Existing data has been kept");
    expect(localStorage.getItem(STORAGE_RESULTS)).toBe("{corrupt");
    await act(async () => {
      await currentApi!.clearLocalData();
    });
    expect(localStorage.getItem(STORAGE_RESULTS)).toBeNull();
  });

  test("protects history changed by another tab before starting more work", async () => {
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    act(() =>
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: STORAGE_RESULTS,
          newValue: "other",
        }),
      ),
    );
    act(() => currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl));
    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    expect(getPlaylistMock).not.toHaveBeenCalled();
    expect(currentApi!.storageWarning).toContain("another tab");
  });

  test("rechecks the full playlist despite a filtered view and updates XML metadata", async () => {
    const response = playlistResponse();
    response.tracks.push({
      ...response.tracks[0],
      title: "Track B",
      track_key_primary: "other",
    });
    getPlaylistMock.mockResolvedValue(response);
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    act(() => currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl));
    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    const result = currentApi!.multiResults[0][1];
    matchSnapshotWithXmlMock.mockImplementation(async (raw: string) => {
      const snapshot = JSON.parse(raw);
      return {
        ...snapshot,
        tracks: snapshot.tracks.map((t: Record<string, unknown>) => ({
          ...t,
          owned: true,
          owned_reason: "exact",
        })),
        meta: { ownership_rules_version: 3 },
      };
    });
    const file = new File(["<DJ_PLAYLISTS/>"], "new-library.xml", {
      type: "text/xml",
    });
    await act(async () => {
      await currentApi!.applySnapshotWithXml(file, result, [result.tracks[0]]);
    });
    expect(
      JSON.parse(matchSnapshotWithXmlMock.mock.calls[0][0]).tracks,
    ).toHaveLength(2);
    expect(
      currentApi!.multiResults[0][1].tracks.every((t) => t.owned === true),
    ).toBe(true);
    expect(currentApi!.multiResults[0][1].rekordboxMeta?.filename).toBe(
      "new-library.xml",
    );
    expect(saveRekordboxXmlFileMock).toHaveBeenCalledWith(file);
  });

  test("finishes the XML save after results are committed even if cancel arrives", async () => {
    getPlaylistMock.mockResolvedValue(playlistResponse());
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    act(() => currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl));
    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    const result = currentApi!.multiResults[0][1];
    matchSnapshotWithXmlMock.mockImplementation(async (raw: string) => {
      const snapshot = JSON.parse(raw);
      return {
        ...snapshot,
        tracks: snapshot.tracks.map((t: Record<string, unknown>) => ({
          ...t,
          owned: true,
          owned_reason: "exact",
        })),
        meta: { ownership_rules_version: 3 },
      };
    });
    let releaseSave: (() => void) | null = null;
    saveRekordboxXmlFileMock.mockImplementation(
      (file: File) =>
        new Promise((resolve) => {
          releaseSave = () =>
            resolve({
              filename: file.name,
              uploadedAt: "2026-06-12T00:00:00.000Z",
              lastModified: file.lastModified,
              size: file.size,
              type: file.type || "text/xml",
            });
        }),
    );
    const file = new File(["<DJ_PLAYLISTS/>"], "new-library.xml", {
      type: "text/xml",
    });
    const controller = new AbortController();
    let settled = "";
    let pending!: Promise<void>;
    await act(async () => {
      pending = currentApi!
        .applySnapshotWithXml(file, result, result.tracks, controller.signal)
        .then(
          () => {
            settled = "resolved";
          },
          () => {
            settled = "rejected";
          },
        );
      await Promise.resolve();
    });
    expect(saveRekordboxXmlFileMock).toHaveBeenCalledWith(file);
    expect(
      currentApi!.multiResults[0][1].tracks.every((t) => t.owned === true),
    ).toBe(true);
    controller.abort();
    await act(async () => {
      releaseSave?.();
      await pending;
    });
    expect(settled).toBe("resolved");
    expect(currentApi!.multiResults[0][1].rekordboxMeta?.filename).toBe(
      "new-library.xml",
    );
    expect(
      currentApi!.multiResults[0][1].tracks.every((t) => t.owned === true),
    ).toBe(true);
  });

  test.each(["network", "busy"])(
    "a restored playlist can be retried after %s without retaining old XML claims",
    async (failure) => {
      localStorage.setItem(
        STORAGE_RESULTS,
        JSON.stringify({
          version: 2,
          results: [
            {
              url: spotifyPlaylistUrl,
              summary: {
                title: "Saved",
                total: 1,
                hasRekordboxData: true,
                rekordboxMeta: { filename: "old.xml" },
              },
            },
          ],
        }),
      );
      await act(async () => {
        root.render(<Harness onRender={(api) => void (currentApi = api)} />);
      });
      expect(currentApi!.multiResults).toHaveLength(1);
      const url = currentApi!.multiResults[0][0];
      getPlaylistMock
        .mockRejectedValueOnce(
          failure === "busy"
            ? { status: 503, retryAt: Date.now() + 5000 }
            : new Error("Network error"),
        )
        .mockResolvedValueOnce(playlistResponse());
      await act(async () => {
        await currentApi!.ensureHydrated(url);
      });
      expect(currentApi!.multiResults[0][1].errorText).toBeTruthy();
      if (failure === "busy") {
        await act(async () => {
          await currentApi!.ensureHydrated(url, true);
        });
        expect(getPlaylistMock).toHaveBeenCalledTimes(1);
        vi.spyOn(Date, "now").mockReturnValue(currentApi!.retryAt! + 1);
      }
      try {
        await act(async () => {
          await currentApi!.ensureHydrated(url, true);
        });
      } finally {
        if (failure === "busy") vi.mocked(Date.now).mockRestore();
      }
      expect(currentApi!.multiResults[0][1].tracks).toHaveLength(1);
      expect(currentApi!.multiResults[0][1].hasRekordboxData).toBe(false);
      expect(currentApi!.multiResults[0][1].rekordboxMeta).toBeNull();
    },
  );

  test("fetches one playlist per Spotify ID and reuses the saved key across separate submissions", async () => {
    const id = "0jKqvXbsroCPdccFmORnPz";
    const url = "https://open.spotify.com/playlist/" + id;
    const other = id.toLowerCase();
    getPlaylistMock.mockImplementation(
      async ({ url: input }: { url: string }) =>
        playlistResponse({ playlist_id: input === other ? other : id }),
    );
    await act(async () =>
      root.render(<Harness onRender={(api) => void (currentApi = api)} />),
    );
    await flush();
    async function submit(value: string) {
      act(() => currentApi!.setPlaylistUrlInput(value));
      await act(async () => {
        await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
      });
      await flush();
    }
    await submit(
      [
        url,
        url + "?si=shared",
        url + "/",
        "spotify:playlist:" + id,
        id,
        other,
      ].join("\n"),
    );
    expect(getPlaylistMock).toHaveBeenCalledTimes(2);
    expect(currentApi!.progressItems).toHaveLength(2);
    expect(currentApi!.multiResults.map(([key]) => key)).toEqual([other, url]);
    await submit(id);
    expect(getPlaylistMock).toHaveBeenCalledTimes(3);
    expect(currentApi!.multiResults.map(([key]) => key)).toEqual([url, other]);
    expect(currentApi!.lastCompleted?.key).toBe(url);
    expect(currentApi!.resumableDraft).toBeNull();
  });

  test("loads a Spotify playlist and normalizes tracks into multiResults", async () => {
    getPlaylistMock.mockResolvedValue(playlistResponse());

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    expect(currentApi).not.toBeNull();

    act(() => {
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    await flush();

    expect(getPlaylistMock).toHaveBeenCalledTimes(1);
    expect(getPlaylistMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://open.spotify.com/playlist/abc123",
        source: "spotify",
        refresh: false,
        signal: expect.any(AbortSignal),
      }),
    );

    expect(currentApi!.errorText).toBeNull();
    expect(currentApi!.loading).toBe(false);
    expect(currentApi!.multiResults).toHaveLength(1);
    expect(currentApi!.progressItems).toEqual([
      expect.objectContaining({
        url: "https://open.spotify.com/playlist/abc123",
        status: "done",
        message: "1 tracks",
      }),
    ]);

    const [url, result] = currentApi!.multiResults[0];
    expect(url).toBe(spotifyPlaylistUrl);
    expect(result.title).toBe("My Playlist");
    expect(result.playlist_id).toBe("abc123");
    expect(result.playlistUrl).toBe("https://open.spotify.com/playlist/abc123");
    expect(result.total).toBe(1);
    expect(result.hasRekordboxData).toBe(false);
    expect(result.meta).toEqual(
      expect.objectContaining({
        cache_hit: true,
        refresh: false,
        client_total_ms: expect.any(Number),
        client_api_ms: expect.any(Number),
        client_map_ms: expect.any(Number),
        client_overhead_ms: expect.any(Number),
        payload_bytes: expect.any(Number),
      }),
    );
    expect(result.meta).not.toHaveProperty("blocked_hint");
    expect(result.tracks).toEqual([
      expect.objectContaining({
        index: 1,
        title: "Track A",
        artist: "Artist A",
        album: "Album A",
        isrc: "JP1234567890",
        spotifyUrl: "https://open.spotify.com/track/track-a",
        appleUrl: undefined,
        stores: {
          beatport: "https://beatport.example/track-a",
          bandcamp: "",
          itunes: "",
        },
        owned: false,
        ownedReason: undefined,
        trackKeyPrimary: "isrc:JP1234567890",
        trackKeyFallback: "norm:track a|artist a|album a",
        trackKeyPrimaryType: "isrc",
        trackKeyGuess: "",
      }),
    ]);
  });

  test("rejects a Spotify album URL before analysis starts", async () => {
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    act(() => {
      currentApi!.setPlaylistUrlInput(
        "https://open.spotify.com/album/588N4Kt4446o660ARpswUD",
      );
    });

    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });

    expect(currentApi!.loading).toBe(false);
    expect(currentApi!.phaseLabel).toBeNull();
    expect(currentApi!.errorText).toBe(
      "Enter a Spotify playlist URL, URI, or ID.",
    );
    expect(currentApi!.errorMeta).toEqual(
      expect.objectContaining({ error_code: "PLAYLIST_INVALID" }),
    );
    expect(getPlaylistMock).not.toHaveBeenCalled();
    expect(postPlaylistWithRekordboxUploadMock).not.toHaveBeenCalled();
  });

  test("checks library contents before resuming after reload", async () => {
    const key = "playlist-shopper-analysis-draft";
    const first = new File(["A"], "collection.xml");
    postPlaylistWithRekordboxUploadMock.mockRejectedValueOnce({
      message: "Temporary failure",
      code: "SPOTIFY_UNAVAILABLE",
      retryable: true,
    });
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    act(() => {
      currentApi!.setRekordboxFile(first);
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });
    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    const saved = localStorage.getItem(key)!;
    expect(JSON.parse(saved).xmlFingerprint).toBe("a".repeat(64));
    act(() => root.unmount());
    root = createRoot(container);
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    readLibrary.mockResolvedValueOnce({ fingerprint: "b".repeat(64) });
    act(() => {
      currentApi!.setRekordboxFile(new File(["B"], first.name));
    });
    await act(async () => currentApi!.resumeAnalysis());
    expect(currentApi!.errorText).toContain("differs");
    expect(currentApi!.isProcessing).toBe(false);
    expect(localStorage.getItem(key)).toBe(saved);
    expect(postPlaylistWithRekordboxUploadMock).toHaveBeenCalledTimes(1);
    expect(getPlaylistMock).not.toHaveBeenCalled();
    postPlaylistWithRekordboxUploadMock.mockResolvedValueOnce(
      playlistResponse(),
    );
    act(() => {
      currentApi!.setRekordboxFile(new File(["A"], "renamed.xml"));
    });
    await act(async () => currentApi!.resumeAnalysis());
    expect(postPlaylistWithRekordboxUploadMock).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(key)).toBeNull();
  });

  test("keeps older XML drafts available without silently resuming", async () => {
    const key = "playlist-shopper-analysis-draft";
    const saved = JSON.stringify({
      version: 1,
      pendingUrls: [spotifyPlaylistUrl],
      useXml: true,
      refresh: false,
      updatedAt: 1,
    });
    localStorage.setItem(key, saved);
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    await act(async () => currentApi!.resumeAnalysis());
    expect(currentApi!.errorText).toContain("older batch");
    expect(currentApi!.playlistUrlInput).toBe(spotifyPlaylistUrl);
    expect(localStorage.getItem(key)).toBe(saved);
    expect(readLibrary).not.toHaveBeenCalled();
    expect(getPlaylistMock).not.toHaveBeenCalled();
  });

  test("cancelling XML preparation leaves the draft untouched", async () => {
    let finish!: () => void;
    readLibrary.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ fingerprint: "a".repeat(64) });
        }),
    );
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    act(() => {
      currentApi!.setRekordboxFile(new File(["A"], "collection.xml"));
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });
    let pending!: Promise<void>;
    await act(async () => {
      pending = currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    await act(async () => {
      currentApi!.cancelAnalyze();
      finish();
      await pending;
    });
    expect(currentApi!.resumableDraft).toBeNull();
    expect(postPlaylistWithRekordboxUploadMock).not.toHaveBeenCalled();
  });

  test("uses uploaded rekordbox XML on the main Analyze action", async () => {
    const file = new File(["<DJ_PLAYLISTS />"], "collection.xml", {
      type: "text/xml",
      lastModified: Date.UTC(2026, 5, 12, 0, 0, 0),
    });
    postPlaylistWithRekordboxUploadMock.mockResolvedValue(
      playlistResponse({
        tracks: [
          {
            title: "Owned Track",
            artist: "Artist A",
            album: "Album A",
            isrc: "JP1234567890",
            spotify_url: "https://open.spotify.com/track/track-a",
            apple_url: null,
            links: { beatport: "", bandcamp: "", itunes: "" },
            owned: true,
            owned_reason: "rekordbox",
            source: "rekordbox",
            track_key_primary: "isrc:JP1234567890",
            track_key_fallback: "norm:owned track|artist a|album a",
            track_key_primary_type: "isrc",
            track_key_version: "v1",
          },
        ],
      }),
    );

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    act(() => {
      currentApi!.setRekordboxFile(file);
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    expect(getPlaylistMock).not.toHaveBeenCalled();
    expect(postPlaylistWithRekordboxUploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: spotifyPlaylistUrl,
        source: "spotify",
        file,
        refresh: false,
        signal: expect.any(AbortSignal),
      }),
    );
    expect(currentApi!.multiResults[0]?.[1]).toEqual(
      expect.objectContaining({
        hasRekordboxData: true,
        rekordboxMeta: expect.objectContaining({
          filename: "collection.xml",
        }),
      }),
    );
    expect(currentApi!.multiResults[0]?.[1].tracks[0]).toEqual(
      expect.objectContaining({
        owned: true,
        ownedReason: "rekordbox",
      }),
    );
  });

  test("loads saved rekordbox XML and uses it on the main Analyze action", async () => {
    const file = new File(["<DJ_PLAYLISTS />"], "saved-collection.xml", {
      type: "text/xml",
      lastModified: Date.UTC(2026, 5, 11, 0, 0, 0),
    });
    const meta = {
      filename: file.name,
      uploadedAt: "2026-06-12T00:00:00.000Z",
      lastModified: file.lastModified,
      size: file.size,
      type: file.type,
    };
    getSavedRekordboxXmlMetaMock.mockResolvedValue(meta);
    getSavedRekordboxXmlMock.mockResolvedValue({ file, meta });
    postPlaylistWithRekordboxUploadMock.mockResolvedValue(playlistResponse());

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    await flush();

    expect(currentApi!.savedRekordboxXmlMeta).toEqual(meta);

    act(() => {
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    expect(getSavedRekordboxXmlMock).toHaveBeenCalledTimes(1);
    expect(getPlaylistMock).not.toHaveBeenCalled();
    expect(postPlaylistWithRekordboxUploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: spotifyPlaylistUrl,
        source: "spotify",
        file,
        refresh: false,
        signal: expect.any(AbortSignal),
      }),
    );
    expect(currentApi!.rekordboxFile).toBe(file);
    expect(currentApi!.multiResults[0]?.[1].hasRekordboxData).toBe(true);
    expect(currentApi!.multiResults[0]?.[1].rekordboxMeta).toEqual(
      expect.objectContaining({ filename: "saved-collection.xml" }),
    );
  });

  test("Remove deactivates XML so Analyze falls back to plain playlist analysis", async () => {
    const file = new File(["<DJ_PLAYLISTS />"], "collection.xml", {
      type: "text/xml",
      lastModified: Date.UTC(2026, 5, 12, 0, 0, 0),
    });
    getPlaylistMock.mockResolvedValue(playlistResponse());

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    act(() => {
      currentApi!.setRekordboxFile(file);
    });

    await act(async () => {
      await currentApi!.forgetSavedRekordboxXml();
    });

    act(() => {
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    expect(deleteSavedRekordboxXmlMock).toHaveBeenCalledTimes(1);
    expect(currentApi!.rekordboxFile).toBeNull();
    expect(postPlaylistWithRekordboxUploadMock).not.toHaveBeenCalled();
    expect(getPlaylistMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: spotifyPlaylistUrl,
        source: "spotify",
        refresh: false,
        signal: expect.any(AbortSignal),
      }),
    );
    expect(currentApi!.multiResults[0]?.[1].hasRekordboxData).toBe(false);
  });

  test("surfaces a Spotify fetch failure without inserting multiResults", async () => {
    getPlaylistMock.mockRejectedValue({
      message: "request failed",
      data: {
        detail: {
          error: "backend exploded",
          used_source: "spotify",
          meta: {},
        },
      },
    });

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    expect(currentApi).not.toBeNull();

    act(() => {
      currentApi!.setPlaylistUrlInput(
        "https://open.spotify.com/playlist/abc123",
      );
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    await flush();

    expect(getPlaylistMock).toHaveBeenCalledTimes(1);
    expect(currentApi!.loading).toBe(false);
    expect(currentApi!.multiResults).toEqual([]);
    expect(currentApi!.errorText).toBe(
      "Something went wrong. Please try again.",
    );
    expect(currentApi!.progressItems).toEqual([
      expect.objectContaining({
        url: "https://open.spotify.com/playlist/abc123",
        status: "error",
        message: "Something went wrong. Please try again.",
      }),
    ]);
  });

  test("Cancel aborts the request without showing a generic failure", async () => {
    let requestSignal: AbortSignal | undefined;
    getPlaylistMock.mockImplementation(
      ({ signal }: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          requestSignal = signal;
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
    );

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });
    act(() => {
      currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl);
    });

    let analysis: Promise<void>;
    act(() => {
      analysis = currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });
    await flush();
    act(() => {
      currentApi!.cancelAnalyze();
    });
    await act(async () => {
      await analysis!;
    });

    expect(requestSignal?.aborted).toBe(true);
    expect(currentApi!.loading).toBe(false);
    expect(currentApi!.progressItems).toEqual([]);
    expect(currentApi!.errorText).toBeNull();
  });

  test("keeps only the successful result during a mixed multi-URL run", async () => {
    const successUrl = "https://open.spotify.com/playlist/success123";
    const failureUrl = "https://open.spotify.com/playlist/failure456";

    getPlaylistMock
      .mockResolvedValueOnce({
        playlist_id: "success123",
        playlist_name: "Success Playlist",
        playlist_url: successUrl,
        tracks: [
          {
            title: "Track S",
            artist: "Artist S",
            album: "Album S",
            isrc: "JP0000000001",
            spotify_url: "https://open.spotify.com/track/track-s",
            apple_url: null,
            links: {
              beatport: "",
              bandcamp: "",
              itunes: "",
            },
            owned: false,
            owned_reason: null,
            track_key_primary: "isrc:JP0000000001",
            track_key_fallback: "norm:track s|artist s|album s",
            track_key_primary_type: "isrc",
            track_key_version: "v1",
          },
        ],
        meta: {
          cache_hit: false,
          refresh: false,
        },
      })
      .mockRejectedValueOnce({
        message: "request failed",
        data: {
          detail: {
            error: "second playlist failed",
            used_source: "spotify",
            meta: {},
          },
        },
      });

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    expect(currentApi).not.toBeNull();

    act(() => {
      currentApi!.setPlaylistUrlInput(`${successUrl}\n${failureUrl}`);
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    await flush();

    expect(getPlaylistMock).toHaveBeenCalledTimes(2);
    expect(getPlaylistMock.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        url: successUrl,
        source: "spotify",
        refresh: false,
      }),
    );
    expect(getPlaylistMock.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({
        url: failureUrl,
        source: "spotify",
        refresh: false,
      }),
    );

    expect(currentApi!.loading).toBe(false);
    expect(currentApi!.multiResults).toHaveLength(1);
    expect(currentApi!.multiResults[0]?.[0]).toBe(successUrl);
    expect(currentApi!.multiResults[0]?.[1]).toEqual(
      expect.objectContaining({
        title: "Success Playlist",
        playlist_id: "success123",
        playlistUrl: successUrl,
        total: 1,
      }),
    );
    expect(currentApi!.errorText).toBe(
      "Something went wrong. Please try again.",
    );
    expect(currentApi!.progressItems).toEqual([
      expect.objectContaining({
        url: successUrl,
        status: "done",
        message: "1 tracks",
      }),
      expect.objectContaining({
        url: failureUrl,
        status: "error",
        message: "Something went wrong. Please try again.",
      }),
    ]);

    getPlaylistMock.mockResolvedValueOnce({
      playlist_id: "failure123",
      playlist_name: "Recovered Playlist",
      playlist_url: failureUrl,
      tracks: [
        {
          title: "Recovered Track",
          artist: "Artist R",
          album: "Album R",
          isrc: "JP0000000003",
          spotify_url: "https://open.spotify.com/track/recovered-track",
          apple_url: null,
          links: {
            beatport: "",
            bandcamp: "",
            itunes: "",
          },
          owned: false,
          owned_reason: null,
          track_key_primary: "isrc:JP0000000003",
          track_key_fallback: "norm:recovered track|artist r|album r",
          track_key_primary_type: "isrc",
          track_key_version: "v1",
        },
      ],
      meta: {
        cache_hit: false,
        refresh: false,
      },
    });

    await act(async () => {
      currentApi!.retryFailed();
    });

    await flush();

    expect(getPlaylistMock).toHaveBeenCalledTimes(3);
    expect(getPlaylistMock.mock.calls[2]?.[0]).toEqual(
      expect.objectContaining({
        url: failureUrl,
        source: "spotify",
        refresh: false,
      }),
    );
    expect(currentApi!.multiResults[0]?.[0]).toBe(failureUrl);
    expect(currentApi!.multiResults[0]?.[1]).toEqual(
      expect.objectContaining({
        title: "Recovered Playlist",
        playlist_id: "failure123",
      }),
    );
  });

  test("replaces only matching URLs and preserves unrelated existing multiResults", async () => {
    const targetUrl = "https://open.spotify.com/playlist/replace123";
    const preservedUrl = "https://open.spotify.com/playlist/preserve456";

    getPlaylistMock.mockResolvedValue({
      playlist_id: "replace123",
      playlist_name: "Fresh Playlist",
      playlist_url: targetUrl,
      tracks: [
        {
          title: "Fresh Track",
          artist: "Fresh Artist",
          album: "Fresh Album",
          isrc: "JP0000000002",
          spotify_url: "https://open.spotify.com/track/fresh-track",
          apple_url: null,
          links: {
            beatport: "",
            bandcamp: "",
            itunes: "",
          },
          owned: false,
          owned_reason: null,
          track_key_primary: "isrc:JP0000000002",
          track_key_fallback: "norm:fresh track|fresh artist|fresh album",
          track_key_primary_type: "isrc",
          track_key_version: "v1",
        },
      ],
      meta: {
        cache_hit: false,
        refresh: false,
      },
    });

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    expect(currentApi).not.toBeNull();

    act(() => {
      currentApi!.setMultiResults([
        [
          targetUrl,
          {
            title: "Stale Playlist",
            total: 99,
            playlistUrl: targetUrl,
            playlist_id: "replace123",
            playlist_name: "Stale Playlist",
            tracks: [],
            analyzedAt: 1,
            hasRekordboxData: false,
          },
        ],
        [
          preservedUrl,
          {
            title: "Preserved Playlist",
            total: 2,
            playlistUrl: preservedUrl,
            playlist_id: "preserve456",
            playlist_name: "Preserved Playlist",
            tracks: [],
            analyzedAt: 2,
            hasRekordboxData: false,
          },
        ],
      ]);
      currentApi!.setPlaylistUrlInput(targetUrl);
    });

    await act(async () => {
      await currentApi!.handleAnalyze({
        preventDefault() {},
      } as FormEvent);
    });

    await flush();

    expect(getPlaylistMock).toHaveBeenCalledTimes(1);
    expect(currentApi!.errorText).toBeNull();
    expect(currentApi!.multiResults).toHaveLength(2);
    expect(currentApi!.multiResults[0]?.[0]).toBe(targetUrl);
    expect(currentApi!.multiResults[0]?.[1]).toEqual(
      expect.objectContaining({
        title: "Fresh Playlist",
        total: 1,
        playlistUrl: targetUrl,
        playlist_id: "replace123",
        playlist_name: "Fresh Playlist",
      }),
    );
    expect(currentApi!.multiResults[1]).toEqual([
      preservedUrl,
      expect.objectContaining({
        title: "Preserved Playlist",
        total: 2,
        playlistUrl: preservedUrl,
        playlist_id: "preserve456",
        playlist_name: "Preserved Playlist",
      }),
    ]);
    expect(currentApi!.progressItems).toEqual([
      expect.objectContaining({
        url: targetUrl,
        status: "done",
        message: "1 tracks",
      }),
    ]);
  });

  test("attempts automatic hydration only once after a failure", async () => {
    getPlaylistMock.mockRejectedValue(new Error("backend unavailable"));

    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    act(() => {
      currentApi!.setMultiResults([
        [
          spotifyPlaylistUrl,
          {
            title: "Stored Playlist",
            total: 1,
            playlistUrl: spotifyPlaylistUrl,
            playlist_id: "abc123",
            playlist_name: "Stored Playlist",
            tracks: [],
            analyzedAt: 1,
            hasRekordboxData: false,
          },
        ],
      ]);
    });
    await flush();

    await act(async () => {
      await currentApi!.ensureHydrated(spotifyPlaylistUrl);
      await currentApi!.ensureHydrated(spotifyPlaylistUrl);
    });

    expect(getPlaylistMock).toHaveBeenCalledTimes(1);
    expect(currentApi!.multiResults[0]?.[1].errorText).toBeTruthy();
  });

  test("removes persisted results when the final result is deleted", async () => {
    await act(async () => {
      root.render(<Harness onRender={(api) => void (currentApi = api)} />);
    });

    act(() => {
      currentApi!.setMultiResults([
        [
          spotifyPlaylistUrl,
          {
            title: "Stored Playlist",
            total: 1,
            playlistUrl: spotifyPlaylistUrl,
            playlist_id: "abc123",
            playlist_name: "Stored Playlist",
            tracks: [],
            analyzedAt: 1,
            hasRekordboxData: false,
          },
        ],
      ]);
    });
    await flush();
    window.localStorage.setItem(STORAGE_RESULTS, "stale");

    act(() => {
      currentApi!.setMultiResults([]);
    });
    await flush();

    expect(window.localStorage.getItem("spotify-shopper-results")).toBeNull();
  });
  test("does not leave terminal Spotify failures in resumable work", async () => {
    getPlaylistMock.mockRejectedValue({
      message: "Restricted playlist",
      code: "SPOTIFY_ACCESS_RESTRICTED",
      retryable: false,
    });
    await act(async () =>
      root.render(<Harness onRender={(api) => void (currentApi = api)} />),
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    act(() => currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl));
    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    expect(currentApi!.errorText).toBe("Restricted playlist");
    expect(currentApi!.resumableDraft).toBeNull();
  });
  test("keeps retryable Spotify failures in resumable work", async () => {
    getPlaylistMock.mockRejectedValue({
      message: "Temporary failure",
      code: "SPOTIFY_UNAVAILABLE",
      retryable: true,
    });
    await act(async () =>
      root.render(<Harness onRender={(api) => void (currentApi = api)} />),
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    act(() => currentApi!.setPlaylistUrlInput(spotifyPlaylistUrl));
    await act(async () => {
      await currentApi!.handleAnalyze({ preventDefault() {} } as FormEvent);
    });
    expect(currentApi!.resumableDraft?.pendingUrls).toContain(
      spotifyPlaylistUrl,
    );
  });
});
