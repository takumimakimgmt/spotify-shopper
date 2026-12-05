/// <reference lib="webworker" />
import { libraryEntriesFromXml } from "./prepareXmlUpload";

const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.onmessage = (event: MessageEvent<{ file: File }>) => {
  const file = event.data.file;
  void file
    .text()
    .then(async (xml) => {
      const entries = libraryEntriesFromXml(xml);
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(
          JSON.stringify({ schema: "local-library-v1", entries }),
        ),
      );
      worker.postMessage({
        entries,
        fingerprint: Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(""),
      });
    })
    .catch((error: unknown) => {
      worker.postMessage({
        error:
          error instanceof Error ? error.message : "The XML could not be read.",
      });
    });
};
