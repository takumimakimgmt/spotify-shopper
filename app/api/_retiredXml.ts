// Do not parse, echo, log or forward the request body.
export function retiredXml() {
  return Response.json(
    {
      error: "xml_api_retired",
      message: "Compare your XML locally in Playlist Shopper.",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
