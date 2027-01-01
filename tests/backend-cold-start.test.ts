// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxyToBackend } from "../app/api/_proxy";
import { fetchPlaylist } from "../lib/api/playlist";

const playlistId = "1111111111111111111111";
const path = `/api/playlist?url=${playlistId}`;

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
  vi.stubEnv("BACKEND_URL", "https://backend.example");
  vi.stubEnv("BACKEND_HOST_ALLOWLIST", "backend.example");
  vi.stubEnv("PROXY_TIMEOUT_MS", undefined);
  vi.stubEnv("PROXY_INCLUDE_DIAGNOSTICS", undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function mockProxy(delayMs: number) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
    String(input).startsWith("/api/")
      ? proxyToBackend(
          new NextRequest(`https://app.example${String(input)}`, {
            signal: init?.signal,
          }),
          "playlist",
        )
      : delayedResponse(delayMs, init?.signal, playlistResponse),
  );
}

it("reads a playlist after a simulated 60-second cold start without a second health request", async () => {
  const fetchMock = mockProxy(60_000);
  const pending = fetchPlaylist({ url: playlistId });
  await vi.advanceTimersByTimeAsync(60_000);
  expect((await pending).tracks).toHaveLength(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[0]?.[0]).toContain("/api/playlist?");
  expect(fetchMock.mock.calls[1]?.[0]).toContain("/api/playlist?");
});

it("does not add waiting time to a warm request", async () => {
  const fetchMock = mockProxy(100);
  const pending = fetchPlaylist({ url: playlistId });
  await vi.advanceTimersByTimeAsync(100);
  expect((await pending).tracks).toHaveLength(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("returns a classified timeout rather than retrying a long-running request", async () => {
  const fetchMock = mockProxy(90_000);
  const rejection = expect(
    fetchPlaylist({ url: playlistId }),
  ).rejects.toMatchObject({
    status: 504,
    code: "upstream_timeout",
    message: "Analysis took too long. Please try again.",
    retryable: true,
  });
  await vi.advanceTimersByTimeAsync(85_000);
  await rejection;
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(console.warn).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: "timeout", status: 504 }),
  );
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

it("keeps the shorter health timeout and distinguishes transport failure", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation((_input, init) =>
    delayedResponse(60_000, init?.signal, playlistResponse),
  );
  const pending = proxyToBackend(
    new NextRequest("https://app.example/api/backend-health"),
    "health",
  );
  await vi.advanceTimersByTimeAsync(25_000);
  expect((await pending).status).toBe(504);

  vi.mocked(fetch).mockRejectedValue(new Error("private error detail"));
  const response = await proxyToBackend(
    new NextRequest(`https://app.example${path}`),
    "playlist",
  );
  expect(response.status).toBe(502);
  expect(await response.json()).toMatchObject({ error: "proxy_failed" });
  expect(console.warn).toHaveBeenCalledWith(
    expect.objectContaining({ outcome: "transport_error", status: 502 }),
  );
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
    "private error detail",
  );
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
