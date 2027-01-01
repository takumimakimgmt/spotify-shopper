import { describe, expect, it } from "vitest";
import robots from "../app/robots";
import sitemap from "../app/sitemap";

describe("search discovery", () => {
  it("allows public pages for search crawlers and excludes API routes", () => {
    const config = robots();
    expect(config.rules).toEqual(
      expect.arrayContaining(
        ["*", "OAI-SearchBot"].map((userAgent) =>
          expect.objectContaining({ userAgent, allow: "/", disallow: "/api/" }),
        ),
      ),
    );
    expect(config.sitemap).toBe("https://www.playlistshopper.com/sitemap.xml");
  });

  it("lists only the canonical public homepage and buying guide", () => {
    expect(sitemap()).toEqual([
      { url: "https://www.playlistshopper.com/" },
      {
        url: "https://www.playlistshopper.com/guides/buy-tracks-from-spotify-playlist",
      },
    ]);
  });
});
