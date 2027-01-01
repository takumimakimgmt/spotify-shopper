import { describe, expect, it } from "vitest";
import robots from "../app/robots";
import sitemap from "../app/sitemap";
import { buyingGuideMetadata, guidePaths } from "../lib/seo/buyingGuide";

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

  it("lists only the canonical public homepage and both language-specific buying guides", () => {
    expect(sitemap()).toEqual([
      { url: "https://www.playlistshopper.com/" },
      {
        url: "https://www.playlistshopper.com/guides/buy-tracks-from-spotify-playlist",
      },
      {
        url: "https://www.playlistshopper.com/ja/guides/buy-tracks-from-spotify-playlist",
      },
    ]);
  });

  it("uses self-canonicals and reciprocal language alternates for both guides", () => {
    expect(buyingGuideMetadata("en").alternates).toEqual({
      canonical: guidePaths.en,
      languages: {
        en: guidePaths.en,
        ja: guidePaths.ja,
        "x-default": guidePaths.en,
      },
    });
    expect(buyingGuideMetadata("ja").alternates).toEqual({
      canonical: guidePaths.ja,
      languages: {
        en: guidePaths.en,
        ja: guidePaths.ja,
        "x-default": guidePaths.en,
      },
    });
    expect(buyingGuideMetadata("en").openGraph?.url).toBe(guidePaths.en);
    expect(buyingGuideMetadata("ja").openGraph?.url).toBe(guidePaths.ja);
  });
});
