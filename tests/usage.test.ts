// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanPageUrl, parseSteps } from "@/lib/usage/events";
import { POST } from "@/app/api/usage/route";

afterEach(() => {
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
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const { reached } = await import("@/lib/usage/client");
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
