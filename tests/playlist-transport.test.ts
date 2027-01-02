// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchPlaylist } from "../lib/api/playlist";

const playlistId = "1111111111111111111111";

function playlistResponse() {
  return Response.json({
    playlist_id: playlistId,
    playlist_name: "Test",
    tracks: [{ title: "Song", artist: "Artist" }],
  });
}

function delayedResponse(
  ms: number,
  signal: AbortSignal | null | undefined,
  response: () => Response,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve(response());
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("waits for a slow playlist without a health probe", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((_input, init) =>
      delayedResponse(60000, init?.signal, playlistResponse),
    );
  const result = fetchPlaylist({ url: playlistId });
  await vi.advanceTimersByTimeAsync(60000);
  expect((await result).tracks).toHaveLength(1);
  expect(mock).toHaveBeenCalledTimes(1);
  expect(mock.mock.calls[0][0]).toContain("/api/playlist?");
});
it("retains one retry for a quick transient response", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("busy", { status: 503 }))
    .mockImplementation(async () => playlistResponse());
  const pending = fetchPlaylist({ url: playlistId });
  await vi.advanceTimersByTimeAsync(1_000);
  expect((await pending).tracks).toHaveLength(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("can cancel a slow playlist fetch without automatically retrying", async () => {
  const caller = new AbortController();
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((_input, init) =>
      delayedResponse(60_000, init?.signal, playlistResponse),
    );
  const pending = fetchPlaylist({ url: playlistId, signal: caller.signal });
  const rejection = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  await vi.advanceTimersByTimeAsync(30_000);
  caller.abort();
  await rejection;
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("pauses immediately on a playlist rate limit even with the cold-start deadline", async () => {
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("busy", {
      status: 429,
      headers: { "retry-after": "3" },
    }),
  );
  await expect(fetchPlaylist({ url: playlistId })).rejects.toMatchObject({
    status: 429,
    retryAt: Date.now() + 3000,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each([
  ["5", 5000],
  ["Tue, 01 Jan 2030 00:01:00 GMT", 60000],
  ["invalid", 5000],
])(
  "propagates a busy server's Retry-After %s without another request",
  async (value, wait) => {
    vi.setSystemTime(new Date("2030-01-01T00:00:00Z"));
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        Response.json(
          { detail: "Server busy. Try again shortly." },
          { status: 503, headers: { "Retry-After": String(value) } },
        ),
      );
    const check = expect(
      fetchPlaylist({ url: playlistId }),
    ).rejects.toMatchObject({
      status: 503,
      retryAt: Date.now() + Number(wait),
      retryable: true,
    });
    await vi.advanceTimersByTimeAsync(60001);
    await check;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

it("pauses after the one quick retry if a 503 has no deadline", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => new Response("busy", { status: 503 }));
  const check = expect(
    fetchPlaylist({ url: playlistId }),
  ).rejects.toMatchObject({ status: 503, retryAt: Date.now() + 5400 });
  await vi.advanceTimersByTimeAsync(1000);
  await check;
  expect(mock).toHaveBeenCalledTimes(2);
});
