// Mirror core.py and lib/rekordbox/normalizer.py v1 for saved data and exports.
const base = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[—–−―]/g, "-");
const strip = (s: string) =>
  s.replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "");
const clean = (s: string) =>
  s.replace(/\s+/g, " ").trim().replaceAll("|", "／").replaceAll("\\", "＼");
const feat = /\s+(?:feat\.|ft\.|featuring)\s+/;
const quote = (s: string) =>
  encodeURIComponent(s)
    .replace(
      /[!'()*]/g,
      (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
    )
    .replaceAll("%20", "+");
export function publicFields({
  title,
  artist,
  album,
  isrc,
}: {
  title: string;
  artist: string;
  album: string;
  isrc?: string;
}) {
  const name = strip(
    base(title)
      .replaceAll("_", " ")
      .replace(
        /\s+(?:\d{2,3}(?:\.\d+)?|\d{2,3}\s*-\s*\d{2,3}(?:\.\d+)?)\s*$/,
        "",
      )
      .replace(/\s+master$/, ""),
  )
    .split(feat)[0]
    .replace(
      /\s*-\s*(?:.*\b)?(?:original mix|extended mix|extended|radio edit|club mix|dub mix|dub|vip|edit|remix|mix)\b.*$/,
      "",
    );
  const lead = base(artist)
    .split(/,|&| and /)[0]
    .trim()
    .split(feat)[0];
  const record = clean(strip(base(album)));
  const fallback =
    "norm:" + [clean(name), clean(lead), ...(record ? [record] : [])].join("|");
  const code = isrc?.trim().toUpperCase() || "";
  const query = quote((title.trim() + " " + artist.trim()).trim());
  return {
    track_key_primary: code ? "isrc:" + code : fallback,
    track_key_primary_type: code ? "isrc" : "norm",
    track_key_fallback: fallback,
    track_key_version: "v1",
    links: {
      beatport: "https://www.beatport.com/search?q=" + (query || quote(code)),
      bandcamp: "https://bandcamp.com/search?q=" + query,
      itunes: "https://music.apple.com/search?term=" + (quote(code) || query),
    },
  };
}
