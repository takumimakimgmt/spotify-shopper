import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://www.playlistshopper.com/" },
    {
      url: "https://www.playlistshopper.com/guides/buy-tracks-from-spotify-playlist",
    },
    {
      url: "https://www.playlistshopper.com/ja/guides/buy-tracks-from-spotify-playlist",
    },
  ];
}
