import { SaxesParser, type SaxesAttributeNS, type SaxesTag } from "saxes";
import type { LibraryEntry } from "./localMatcher";

const FIELDS = ["Name", "Artist", "Album", "ISRC"] as const;
const UNSUPPORTED_XML = "XML document types and entities are not supported.";

function attributeValue(tag: SaxesTag, name: string): string | null {
  const found = (tag.attributes as Record<string, SaxesAttributeNS | string>)[
    name
  ];
  if (typeof found === "string") return found;
  return found?.value ?? null;
}

function trackEntry(tag: SaxesTag): LibraryEntry | "too-long" {
  const track: LibraryEntry = { title: "", artist: "", album: "" };
  for (const field of FIELDS) {
    const value = attributeValue(tag, field);
    if ((value?.length ?? 0) > 2048) return "too-long";
    if (field === "Name") track.title = value || "";
    if (field === "Artist") track.artist = value || "";
    if (field === "Album") track.album = value || "";
    if (field === "ISRC") track.isrc = value;
  }
  const seconds = Number(attributeValue(tag, "TotalTime"));
  if (Number.isFinite(seconds) && seconds > 0 && seconds < 86400)
    track.duration_ms = seconds * 1000;
  return track;
}

/**
 * Stream library entries with saxes. The XML grammar belongs to saxes;
 * this function only applies Playlist Shopper's collection limits and
 * retains track fields used for local matching.
 */
export function scanLibraryEntries(xml: string): LibraryEntry[] {
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(xml)) throw new Error(UNSUPPORTED_XML);
  if (xml.charCodeAt(0) === 0xfeff) throw new Error("Invalid XML file.");
  const parser = new SaxesParser({
    xmlns: true,
    // Match DOMParser, which rejects XML 1.1 character references.
    defaultXMLVersion: "1.0",
    forceXMLVersion: true,
  });
  const entries: LibraryEntry[] = [];
  const stack: string[] = [];
  let depth = 0;
  let nodes = 0;
  let collections = 0;
  let limited = false;
  let trackLimit = false;
  let fieldTooLong = false;
  parser.on("error", (error) => {
    throw error;
  });
  parser.on("doctype", () => {
    throw new Error(UNSUPPORTED_XML);
  });
  parser.on("opentag", (tag) => {
    // DOMParser reports a parsererror element for malformed XML, and
    // querySelector("parsererror") also matches a real element of that name.
    if (tag.local === "parsererror") throw new Error("Invalid XML file.");
    nodes += 1;
    if (tag.name === "COLLECTION") collections += 1;
    const nextDepth = depth + 1;
    if (nodes > 300_000 || nextDepth > 64) limited = true;
    if (
      !limited &&
      stack[stack.length - 1] === "COLLECTION" &&
      tag.name === "TRACK"
    ) {
      if (entries.length >= 100_000) trackLimit = true;
      else {
        const entry = trackEntry(tag);
        if (entry === "too-long") fieldTooLong = true;
        else entries.push(entry);
      }
    }
    if (stack.length === depth) stack.push(tag.name);
    depth = nextDepth;
  });
  parser.on("closetag", () => {
    if (depth === 0) return;
    depth -= 1;
    if (stack.length > depth) stack.pop();
  });
  try {
    parser.write(xml);
    parser.close();
  } catch (error) {
    if (error instanceof Error && error.message === UNSUPPORTED_XML)
      throw error;
    throw new Error("Invalid XML file.");
  }
  if (collections !== 1) throw new Error("XML must contain one COLLECTION.");
  if (limited) throw new Error("XML structure is too complex.");
  if (trackLimit) throw new Error("XML exceeds 100,000 library entries.");
  if (fieldTooLong) throw new Error("XML track metadata is too long.");
  return entries;
}
