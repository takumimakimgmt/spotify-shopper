import { expect, it } from "vitest";
import {
  libraryEntriesFromXml,
  parseLibraryXml,
} from "@/lib/rekordbox/prepareXmlUpload";

function syntheticXml(tracks: number, cues: number) {
  const parts = ["<DJ_PLAYLISTS><COLLECTION>"];
  for (let index = 0; index < tracks; index += 1) {
    parts.push(
      `<TRACK Name="Track ${index}" Artist="Artist ${index % 50}" Album="Album" TotalTime="180" Location="file:///private/track-${index}.wav">`,
    );
    for (let cue = 0; cue < cues; cue += 1) {
      parts.push(`<POSITION_MARK Name="Cue ${cue}" Start="${cue}"/>`);
    }
    parts.push("</TRACK>");
  }
  parts.push("</COLLECTION></DJ_PLAYLISTS>");
  return parts.join("");
}

async function parseBlocking(tracks: number, cues: number) {
  const xml = syntheticXml(tracks, cues);
  let timerRan = false;
  const pending = new Promise<void>((resolve) => {
    setTimeout(() => {
      timerRan = true;
      resolve();
    }, 0);
  });
  const started = performance.now();
  const entries = parseLibraryXml(xml);
  const parseMs = performance.now() - started;
  expect(timerRan).toBe(false);
  await pending;
  expect(timerRan).toBe(true);
  expect(entries).toHaveLength(tracks);
  expect(entries[0].duration_ms).toBe(180000);
  expect(JSON.stringify(entries[0])).not.toContain("private");
  return {
    tracks,
    cues,
    xmlBytes: Buffer.byteLength(xml),
    parseMs: Math.round(parseMs),
  };
}

it("parses synthetic XML on the calling thread", async () => {
  const sizes = process.env.MEASURE_XML
    ? [
        [1000, 0],
        [10000, 5],
        [25000, 5],
      ]
    : [[1500, 3]];
  const measurements = [];
  for (const [tracks, cues] of sizes) {
    const measurement = await parseBlocking(tracks, cues);
    measurements.push(measurement);
    if (process.env.MEASURE_XML) console.info(JSON.stringify(measurement));
  }
  expect(measurements[0].parseMs).toBeGreaterThanOrEqual(0);
  const retained = libraryEntriesFromXml(syntheticXml(1, 2));
  expect(retained[0].title).toBe("Track 0");
  expect(JSON.stringify(retained[0])).not.toContain("private");
  expect(JSON.stringify(libraryEntriesFromXml(syntheticXml(1, 2)))).toBe(
    JSON.stringify(retained),
  );
}, 20_000);
