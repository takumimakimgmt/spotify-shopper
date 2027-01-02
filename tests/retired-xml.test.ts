import { expect, it, vi } from "vitest";
import * as route0 from "@/app/api/match-snapshot-with-xml/route";
import * as route1 from "@/app/api/match_snapshot_with_xml/route";
import * as route2 from "@/app/api/playlist-with-rekordbox/route";
import * as route3 from "@/app/api/playlist-with-rekordbox-upload/route";
import * as route4 from "@/app/api/playlist_with_rekordbox/route";
import * as route5 from "@/app/api/playlist_with_rekordbox_upload/route";

it("retires all XML spellings without reading or forwarding data", async () => {
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  try {
    for (const route of [route0, route1, route2, route3, route4, route5]) {
      for (const method of ["GET", "POST"] as const) {
        const request = new Request("https://example.test/", {
          method,
          body: method === "POST" ? "private-library" : undefined,
        });
        const response = await Reflect.apply(route[method], undefined, [request]);
        expect(response.status).toBe(410);
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(await response.text()).not.toContain("private-library");
        expect(request.bodyUsed).toBe(false);
      }
    }
    expect(network).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
