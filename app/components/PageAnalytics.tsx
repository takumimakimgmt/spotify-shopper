"use client";
import { Analytics } from "@vercel/analytics/react";
import { cleanPageUrl } from "@/lib/usage/events";

export default function PageAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = cleanPageUrl(event.url);
        return url ? { ...event, url } : null;
      }}
    />
  );
}
