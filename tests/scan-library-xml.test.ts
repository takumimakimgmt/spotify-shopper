import { describe, expect, it } from "vitest";
import { parseLibraryXml } from "@/lib/rekordbox/prepareXmlUpload";
import { scanLibraryEntries } from "@/lib/rekordbox/scanLibraryXml";

const samples = [
  '<DJ_PLAYLISTS><COLLECTION><TRACK TrackID="1" Name="Song &amp; Edit" Artist="A &amp; B" Album="Album" ISRC="ID" Location="file://private/track.wav"><POSITION_MARK Name="private"/></TRACK><TRACK Name="Other" Artist="C"/></COLLECTION><PLAYLISTS><TRACK Key="1"/></PLAYLISTS></DJ_PLAYLISTS>',
  '<?xml version="1.0" encoding="UTF-8"?><DJ_PLAYLISTS><COLLECTION><TRACK Name="Song" Artist="" TotalTime="180" Location="file:///private/music.wav"/><TRACK Name="Other" TotalTime="invalid"/></COLLECTION></DJ_PLAYLISTS>',
  "<DJ_PLAYLISTS><COLLECTION><TRACK Name='Quote \" inside' Artist='A' Album='B'/><!-- note --><TRACK Name='Nested'><FOLDER><TRACK Name='Hidden'/></FOLDER></TRACK></COLLECTION></DJ_PLAYLISTS>",
  `<DJ_PLAYLISTS><COLLECTION>${'<TRACK Name="T" Artist="A" Album="B"/>'.repeat(3)}</COLLECTION></DJ_PLAYLISTS>`,
  `<DJ_PLAYLISTS><COLLECTION xmlns="urn:rb"><TRACK Name="A" Artist="B"/></COLLECTION></DJ_PLAYLISTS>`,
  `<?xml version="1.1"?><DJ_PLAYLISTS><COLLECTION><TRACK Name="Ok" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
  `<DJ_PLAYLISTS><ParserError/><COLLECTION><TRACK Name="A" Artist="B"/></COLLECTION></DJ_PLAYLISTS>`,
  '<DJ_PLAYLISTS><COLLECTION><TRACK Name="Hello\nWorld" Artist="A\tB">note</TRACK></COLLECTION></DJ_PLAYLISTS>',
  `<DJ_PLAYLISTS><COLLECTION><TRACK Name="Hello&#10;World" Artist="A&#9;B"/></COLLECTION></DJ_PLAYLISTS>`,
];

describe("worker XML scan", () => {
  it.each(samples)("matches the DOM parser for %#", (xml) => {
    expect(scanLibraryEntries(xml)).toEqual(parseLibraryXml(xml));
  });
  it.each([
    "<broken>",
    "<DJ_PLAYLISTS/>",
    "<R><COLLECTION/><COLLECTION/></R>",
    '<!DOCTYPE R [<!ENTITY e "bad">]><R><COLLECTION/></R>',
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="First" Name="Second" Artist="A"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A & B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A < B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#0;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#x1;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#xD800;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#xFFFE;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="A &amp B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `note<DJ_PLAYLISTS><COLLECTION><TRACK Name="Song" Artist="A"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="Song" Artist="A"/></COLLECTION></DJ_PLAYLISTS>note`,
    `<DJ_PLAYLISTS><!-- bad--comment --><COLLECTION><TRACK Name="Song" Artist="A"/></COLLECTION></DJ_PLAYLISTS>`,
    ` <?xml version="1.0"?><DJ_PLAYLISTS><COLLECTION><TRACK Name="Song" Artist="A"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><COLLECTION><TRACK Name="Song" Artist="A">A & B</TRACK></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><rb:COLLECTION/></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS xmlns:rb="urn:rb"><rb:COLLECTION><rb:TRACK Name="A" Artist="B"/></rb:COLLECTION></DJ_PLAYLISTS>`,
    `<?xml version="1.1"?><DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#x1;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<?xml version="1.1"?><DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#x7;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<?xml version="1.1"?><DJ_PLAYLISTS><COLLECTION><TRACK Name="A&#xB;B" Artist="C"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS><parsererror/><COLLECTION><TRACK Name="A" Artist="B"/></COLLECTION></DJ_PLAYLISTS>`,
    `<DJ_PLAYLISTS xmlns:a="urn:a"><a:parsererror/><COLLECTION><TRACK Name="A" Artist="B"/></COLLECTION></DJ_PLAYLISTS>`,
    `<parsererror/>`,
  ])("rejects %# with the same error", (xml) => {
    let dom = "";
    let scanned = "";
    try {
      parseLibraryXml(xml);
    } catch (error) {
      dom = error instanceof Error ? error.message : "";
    }
    try {
      scanLibraryEntries(xml);
    } catch (error) {
      scanned = error instanceof Error ? error.message : "";
    }
    expect(dom.length).toBeGreaterThan(0);
    expect(scanned).toBe(dom);
  });
  it("rejects a leading BOM before the XML declaration", () => {
    // Chrome's DOMParser rejects this. jsdom accepts it, so it is not compared here.
    expect(() =>
      scanLibraryEntries(
        '\uFEFF<?xml version="1.0"?><DJ_PLAYLISTS><COLLECTION/></DJ_PLAYLISTS>',
      ),
    ).toThrow("Invalid XML file.");
  });
});
