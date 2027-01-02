// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanPageUrl, parseSteps } from "@/lib/usage/events";
import { POST } from "@/app/api/usage/route";

afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

it("does not carry playlist URLs or encoded saved tabs into page views", () => {
  expect(
    cleanPageUrl("https://shop.example/?playlist=private&t=secret#track"),
  ).toBe("https://shop.example/");
  expect(cleanPageUrl("invalid")).toBeNull();
});

it("emits only fixed milestones without referral paths, cookies, request body or duplicate retries", async () => {
  vi.useFakeTimers();
  const send = vi.fn().mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", send);
  const { reached, storeClick, observeWorkspace } =
    await import("@/lib/usage/client");
  const stop = observeWorkspace();
  reached("workspace");
  reached("start");
  reached("start");
  storeClick("other");
  storeClick("Beatport");
  window.dispatchEvent(new Event("pagehide"));
  await vi.advanceTimersByTimeAsync(12000);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("/api/usage", {
    method: "POST",
    mode: "same-origin",
    credentials: "omit",
    keepalive: true,
    referrerPolicy: "origin",
    redirect: "error",
    headers: { "x-shopper-steps": "workspace,start,beatport" },
  });
  reached("loaded");
  storeClick("Beatport");
  storeClick("Bandcamp");
  await vi.advanceTimersByTimeAsync(10000);
  expect(send.mock.calls[1][1].headers["x-shopper-steps"]).toBe(
    "loaded,store_after_load,bandcamp",
  );
  stop?.();
});

it.each([{ doNotTrack: "1" }, { globalPrivacyControl: true }])(
  "skips action reports for privacy preferences %o",
  async (prefs) => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", prefs);
    window.history.replaceState(null, "", "/#usage-check");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const { reached, observeWorkspace } = await import("@/lib/usage/client");
    observeWorkspace();
    expect(log).toHaveBeenCalledExactlyOnceWith("[usage-check] disabled");
    reached("start");
    await vi.advanceTimersByTimeAsync(11000);
    expect(send).not.toHaveBeenCalled();
  },
);

it("only logs whitelisted same-origin metadata", () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const make = (value: string, extra: Record<string, string> = {}) =>
    new Request("https://shop.example/api/usage", {
      method: "POST",
      headers: {
        origin: "https://shop.example",
        "x-shopper-steps": value,
        ...extra,
      },
    });
  for (const value of [
    "",
    "start,start",
    "loaded,filename.xml",
    "https://open.spotify.com/playlist/example",
    "foo",
    "constructor",
  ]) {
    expect(parseSteps(value)).toBeNull();
    expect(POST(make(value)).status).toBe(400);
  }
  expect(POST(make("start", { origin: "https://other.example" })).status).toBe(
    403,
  );
  expect(POST(make("start", { "sec-gpc": "1" })).status).toBe(204);
  expect(log).not.toHaveBeenCalled();
  expect(POST(make("loaded,start")).status).toBe(204);
  expect(log).toHaveBeenCalledExactlyOnceWith("shopper_usage_v1 start,loaded");
});

it("passes a permitted client batch through the route without exposing URL data", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/?playlist=private#usage-check");
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const send = vi.fn(async (path: string, init: RequestInit) => {
    const req = new Request(new URL(path, window.location.origin), init);
    // The browser supplies Origin on a same-origin POST.
    req.headers.set("origin", window.location.origin);
    return POST(req);
  });
  vi.stubGlobal("fetch", send);
  const { reached, storeClick } = await import("@/lib/usage/client");
  reached("workspace");
  reached("start");
  reached("loaded");
  storeClick("Bandcamp");
  storeClick("Bandcamp");
  await vi.advanceTimersByTimeAsync(11000);
  expect(send).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith(
    "shopper_usage_v1 workspace,start,loaded,bandcamp,store_after_load",
  );
  expect(log).toHaveBeenCalledWith("[usage-check] HTTP 204");
  expect(JSON.stringify(log.mock.calls)).not.toContain("private");
});

it("discards pending events if privacy preferences change before flush", async () => {
  vi.useFakeTimers();
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubGlobal("fetch", send);
  const prefs = { globalPrivacyControl: false };
  vi.stubGlobal("navigator", prefs);
  const { reached } = await import("@/lib/usage/client");
  reached("start");
  prefs.globalPrivacyControl = true;
  await vi.advanceTimersByTimeAsync(11000);
  expect(send).not.toHaveBeenCalled();
  prefs.globalPrivacyControl = false;
  reached("loaded");
  await vi.advanceTimersByTimeAsync(11000);
  expect(send.mock.calls[0][1].headers["x-shopper-steps"]).toBe("loaded");
  expect(log).not.toHaveBeenCalled();
});
