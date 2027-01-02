"use client";

import { useId, useState } from "react";
import {
  libraryMatchLabel,
  libraryMatchExplanation,
} from "@/lib/domain/libraryMatch";
import { LOCAL_RULES_VERSION } from "@/lib/rekordbox/localMatcher";
import type { QueueEvidence } from "@/lib/domain/buyQueueEvidence";
import {
  countPurchaseStatuses,
  isPurchaseStatus,
  purchaseStatusOf,
  type PurchaseStatus,
} from "@/lib/domain/purchaseStatus";
import type { PlaylistRow } from "@/lib/types";
import RecordingComparison from "./RecordingComparison";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import {
  TrackIdentity,
  TrackSourceLink,
  TrackStoreLinks,
} from "./TrackPresentation";

type QuietBuyLaterItem = {
  id: string;
  title: string;
  artist: string;
  album?: string;
  isrc?: string;
  spotifyUrl?: string;
  buyUrl: string;
  buyStore: string;
  evidence?: QueueEvidence;
  currentEvidence?: QueueEvidence;
  purchaseStatus?: PurchaseStatus;
};

const STATUS_FILTERS = [
  ["all", "All"],
  ["planned", "Planned purchase"],
  ["purchased", "Purchased"],
  ["held", "On hold"],
] as const;

export default function BuyLaterPanel({
  items,
  onRemove,
  onSetPurchaseStatus,
  onClear,
  onUndoRemove,
  removedCount = 0,
  storageWarning,
  onRetrySave,
  showHeading = true,
}: {
  items: QuietBuyLaterItem[];
  onRemove: (id: string) => void;
  onSetPurchaseStatus?: (id: string, status: PurchaseStatus) => void;
  onClear?: () => void;
  onUndoRemove?: () => void;
  removedCount?: number;
  storageWarning?: string | null;
  onRetrySave?: () => void;
  showHeading?: boolean;
}) {
  const { t: tr } = useI18n();
  const [statusFilter, setStatusFilter] = useState<"all" | PurchaseStatus>(
    "all",
  );
  if (items.length === 0 && !storageWarning && !removedCount) return null;
  const counts = countPurchaseStatuses(items);
  const visible =
    statusFilter === "all"
      ? items
      : items.filter((item) => purchaseStatusOf(item) === statusFilter);
  return (
    <section className="text-sm text-secondary">
      {showHeading && (
        <h2 className="text-lg font-semibold text-foreground">
          {tr("Buy Later")}
        </h2>
      )}
      {storageWarning && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-amber-300/25 p-3 text-amber-200"
        >
          <p>{tr(storageWarning)}</p>
          <button
            type="button"
            onClick={onRetrySave}
            className="mt-2 min-h-10 rounded border border-white/20 px-3"
          >
            {tr("Retry storage")}
          </button>
        </div>
      )}
      {removedCount > 0 && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-3 rounded border border-white/15 p-3"
        >
          <span>
            {tr(
              removedCount === 1
                ? "Removed {count} track"
                : "Removed {count} tracks",
              { count: removedCount },
            )}
          </span>
          <button
            type="button"
            onClick={onUndoRemove}
            className="ps-action-secondary"
          >
            {tr("Undo")}
          </button>
        </div>
      )}
      {items.length > 0 && (
        <>
          <p className="mb-2 text-xs leading-5 text-muted">
            {tr(
              "Most recent additions first. Tracks added together keep their playlist order.",
            )}
          </p>
          <p className="mb-4 text-sm leading-6 text-secondary">
            {tr(
              "Beatport links are affiliate links. Availability and the exact version are not verified.",
            )}
          </p>
          <div
            role="group"
            aria-label={tr("Purchase status")}
            className="mb-4 flex flex-wrap gap-2"
          >
            {STATUS_FILTERS.map(([value, label]) => {
              const count = value === "all" ? items.length : counts[value];
              const pressed = statusFilter === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setStatusFilter(value)}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-sm ${
                    pressed
                      ? "border-accent/50 bg-accent/10 text-foreground"
                      : "border-white/15 text-secondary hover:border-white/30 hover:text-foreground"
                  }`}
                >
                  {tr(label)} <span className="text-emerald-300">{count}</span>
                </button>
              );
            })}
          </div>
          {visible.length === 0 ? (
            <p className="py-6 text-sm text-muted">
              {tr("No tracks with this purchase status.")}
            </p>
          ) : (
            <ul className="divide-y divide-white/10">
              {visible.map((item) => (
                <SavedTrackRow
                  key={item.id}
                  item={item}
                  onRemove={onRemove}
                  onSetPurchaseStatus={onSetPurchaseStatus}
                />
              ))}
            </ul>
          )}
          <details className="mt-5 border-t border-white/10 pt-4 text-xs text-muted">
            <summary className="cursor-pointer">
              {tr("Manage saved tracks")}
            </summary>
            <button
              type="button"
              onClick={() =>
                onClear ? onClear() : items.forEach((item) => onRemove(item.id))
              }
              className="mt-2 min-h-10 text-secondary hover:text-foreground"
            >
              {tr("Clear")}
            </button>
          </details>
        </>
      )}
    </section>
  );
}

function SavedTrackRow({
  item,
  onRemove,
  onSetPurchaseStatus,
}: {
  item: QuietBuyLaterItem;
  onRemove: (id: string) => void;
  onSetPurchaseStatus?: (id: string, status: PurchaseStatus) => void;
}) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = item.currentEvidence;
  const evidence =
    current &&
    (!item.evidence ||
      Date.parse(current.checkedAt || "") >=
        Date.parse(item.evidence.checkedAt || ""))
      ? current
      : item.evidence;
  const stale = !!evidence && evidence.rulesVersion !== LOCAL_RULES_VERSION;
  const row = {
    ...item,
    index: 0,
    album: item.album || "",
    stores: {},
    owned: evidence?.owned ?? null,
    ownedReason: evidence?.ownedReason,
    libraryMatch: evidence?.libraryMatch,
    reviewDecision: evidence?.reviewDecision,
  } as PlaylistRow;
  const updated =
    !!current &&
    !!item.evidence &&
    (current.checkedAt !== item.evidence.checkedAt ||
      current.libraryFingerprint !== item.evidence.libraryFingerprint ||
      current.owned !== item.evidence.owned ||
      current.ownedReason !== item.evidence.ownedReason ||
      current.reviewDecision?.action !== item.evidence.reviewDecision?.action);
  return (
    <li className="py-3 first:pt-0">
      <TrackIdentity
        track={item}
        onInspect={() => setOpen(!open)}
        expanded={open}
        controls={id}
      />
      <div className="mt-2 space-y-1 text-sm leading-6">
        {!item.evidence && current && (
          <p>{t("Current matching result (no saved snapshot)")}</p>
        )}
        <p className="font-medium text-foreground">
          {t(
            !evidence
              ? "No saved matching evidence"
              : stale
                ? "Needs recheck"
                : libraryMatchLabel(row),
          )}
        </p>
        <p>
          {t(
            !evidence
              ? "This older saved track has no matching evidence. Check it with your XML before buying."
              : stale
                ? "This result used older matching rules. Check again with your XML before buying."
                : libraryMatchExplanation(row),
          )}
        </p>
        {updated && (
          <p className="text-review">
            {t("A newer matching result is shown. Review it before buying.")}
          </p>
        )}
        {evidence && (
          <p className="text-muted">
            {evidence.xmlFilename || t("XML")}
            {evidence.checkedAt &&
            Number.isFinite(Date.parse(evidence.checkedAt))
              ? ` · ${new Date(evidence.checkedAt).toLocaleString(language === "ja" ? "ja-JP" : "en-GB")}`
              : ""}
          </p>
        )}
      </div>
      <div
        id={id}
        hidden={!open}
        className="mt-3 border-l border-white/20 pl-3 text-sm"
      >
        <RecordingComparison track={row} />
        <TrackSourceLink track={row} />
        {item.evidence && updated && (
          <p>
            {t("Saved decision:")}{" "}
            {t(libraryMatchLabel({ ...row, ...item.evidence }))}
          </p>
        )}
      </div>
      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-secondary">
        <span>{t("Purchase status")}</span>
        <select
          value={purchaseStatusOf(item)}
          autoComplete="off"
          onChange={(event) => {
            const next = event.target.value;
            if (!isPurchaseStatus(next)) return;
            onSetPurchaseStatus?.(item.id, next);
          }}
          className="min-h-11 rounded-lg border border-slate-700 bg-slate-950/80 px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          {STATUS_FILTERS.filter(([value]) => value !== "all").map(
            ([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ),
          )}
        </select>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <TrackStoreLinks
          track={{
            ...item,
            stores:
              item.buyStore === "Beatport"
                ? { beatport: item.buyUrl }
                : { bandcamp: item.buyUrl },
          }}
        />
        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={t("Remove {title} from Buy Later", { title: item.title })}
          className="ps-action-secondary ml-auto"
        >
          {t("Remove")}
        </button>
      </div>
    </li>
  );
}
