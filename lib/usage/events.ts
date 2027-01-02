// Never include identifiers, counts, paths, error strings or playlist data.
export const steps = [
  "workspace",
  "start",
  "loaded",
  "load_error",
  "xml_start",
  "xml_done",
  "saved",
  "beatport",
  "bandcamp",
  "store_after_load",
] as const;
export type Step = (typeof steps)[number];

export function parseSteps(value: string | null): Step[] | null {
  if (!value || value.length > 160) return null;
  const tokens = value.split(",");
  const known = steps.filter((step) => tokens.includes(step));
  return known.length === tokens.length ? known : null;
}

export function cleanPageUrl(value: string) {
  try {
    const url = new URL(value);
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}
