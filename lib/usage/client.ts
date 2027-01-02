import { steps, type Step } from "./events";

const seen = new Set<Step>();
const pending = new Set<Step>();
let timer: number | undefined;

function permitted() {
  return (
    typeof window !== "undefined" &&
    navigator.doNotTrack !== "1" &&
    !(navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl
  );
}

function flush() {
  window.clearTimeout(timer);
  timer = undefined;
  if (!pending.size || !permitted()) return;
  const value = [...pending].join(",");
  pending.clear();
  try {
    void fetch("/api/usage", {
      method: "POST",
      mode: "same-origin",
      credentials: "omit",
      keepalive: true,
      referrerPolicy: "origin",
      redirect: "error",
      headers: { "x-shopper-steps": value },
    }).catch(() => {});
  } catch {
    // Measurement must never interrupt an action or retry on overload.
  }
}

export function reached(step: Step) {
  if (!permitted() || !steps.includes(step) || seen.has(step)) return;
  seen.add(step);
  pending.add(step);
  if (timer === undefined) timer = window.setTimeout(flush, 10000);
}

export function storeClick(name: string) {
  if (name !== "Beatport" && name !== "Bandcamp") return;
  reached(name === "Beatport" ? "beatport" : "bandcamp");
  if (seen.has("loaded")) reached("store_after_load");
}

export function observeWorkspace() {
  if (!permitted()) return;
  const visibility = () => {
    if (document.visibilityState === "hidden") flush();
    else if (document.visibilityState === "visible") reached("workspace");
  };
  visibility();
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", flush);
  return () => {
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", flush);
  };
}
