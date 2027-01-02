// Do not parse, echo, log or forward the request body.
export function retiredXml() {
  return Response.json(
    {
      error: "xml_api_retired",
      message: "Use Playlist Shopper to compare your XML locally in the browser.",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
