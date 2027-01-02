import { daily } from "@/lib/usage/daily";
import { parseSteps } from "@/lib/usage/events";

export function POST(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (
    origin !== url.origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  const steps = parseSteps(request.headers.get("x-shopper-steps"));
  if (
    !steps ||
    url.search ||
    (request.headers.get("content-length") ?? "0") !== "0" ||
    request.headers.has("transfer-encoding")
  )
    return new Response(null, { status: 400 });
  if (
    request.headers.get("dnt") !== "1" &&
    request.headers.get("sec-gpc") !== "1"
  ) {
    daily(steps);
    console.info("shopper_usage_v1 " + steps.join(","));
  }
  return new Response(null, { status: 204 });
}
