"use client";
import { useI18n } from "@/lib/i18n/LanguageProvider";
export default function XmlHelp() {
  const { t: tr } = useI18n();
  return (
    <details className="text-sm text-muted">
      <summary className="cursor-pointer py-2">
        {tr("XML help and limitations")}
      </summary>
      <div className="space-y-4 pt-2">
        {" "}
        <div className="text-sm text-secondary">
          <h3 className="font-medium text-slate-200">
            {tr("How to export your rekordbox XML")}
          </h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 leading-6 text-muted">
            <li>{tr("Open rekordbox on your computer.")}</li>
            <li>
              {tr(
                "In the File menu, choose “Export Collection in xml format”.",
              )}
            </li>
            <li>{tr("Save the .xml file, then upload it here.")}</li>
          </ol>
          <a
            href="https://rekordbox.com/en/support/faq/operation-hints-7/"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block underline underline-offset-4 hover:text-foreground"
          >
            {tr("rekordbox export help")}
          </a>
        </div>{" "}
        <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-secondary">
          <li>
            {tr(
              "The export contains your whole collection, not just one playlist.",
            )}
          </li>
          <li>
            {tr(
              "Only tracks included in the XML can be checked. Streaming-only tracks may be absent.",
            )}
          </li>
          <li>
            {tr(
              "Files over 50 MB cannot be opened here. Matching runs in your browser; your XML stays on this device.",
            )}
          </li>
        </ul>
        <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm leading-6 text-amber-100">
          {tr(
            "Not in your XML means no match in this export, not proof that you do not own the track. Tracks added after export and streaming-only tracks may be absent.",
          )}
        </p>
        <p className="text-xs leading-5 text-muted">
          {tr(
            "The original XML is saved in this browser for reuse. Library matching runs locally; XML, file paths and recording metadata stay on this device. Use Remove to delete the browser’s saved XML.",
          )}
        </p>
      </div>
    </details>
  );
}
