export const PURCHASE_STATUSES = ["planned", "purchased", "held"] as const;

export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export function isPurchaseStatus(value: unknown): value is PurchaseStatus {
  return value === "planned" || value === "purchased" || value === "held";
}

/**
 * A missing status stays unset and means planned.
 * Any other stored value is planned, so one bad field does not reject the list.
 */
export function normalizePurchaseStatus(
  value: unknown,
): PurchaseStatus | undefined {
  if (value === undefined) return undefined;
  if (isPurchaseStatus(value)) return value;
  return "planned";
}

export function purchaseStatusOf(item: {
  purchaseStatus?: unknown;
}): PurchaseStatus {
  return normalizePurchaseStatus(item.purchaseStatus) ?? "planned";
}

export function countPurchaseStatuses(
  items: Array<{ purchaseStatus?: unknown }>,
) {
  const counts: Record<PurchaseStatus, number> = {
    planned: 0,
    purchased: 0,
    held: 0,
  };
  for (const item of items) counts[purchaseStatusOf(item)] += 1;
  return counts;
}
