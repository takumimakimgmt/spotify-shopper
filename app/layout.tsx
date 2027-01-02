import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PageAnalytics from "./components/PageAnalytics";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.playlistshopper.com"),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Playlist Shopper",
    title: "Playlist Shopper — Spotify & rekordbox Track Matcher for DJs",
    description:
      "Compare Spotify playlists with your rekordbox XML library, find tracks not in your library export, and search Beatport and Bandcamp. Matching runs locally in your browser.",
    locale: "en_US",
    alternateLocale: ["ja_JP"],
    images: [
      {
        url: "/og/playlist-shopper-v2.jpg",
        width: 1734,
        height: 907,
        alt: "Playlist Shopper in bold lettering beside fine circular grooves.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Playlist Shopper — Spotify & rekordbox Track Matcher for DJs",
    description:
      "Compare Spotify playlists with rekordbox XML and find tracks to research on Beatport and Bandcamp.",
    images: [
      {
        url: "/og/playlist-shopper-v2.jpg",
        alt: "Playlist Shopper in bold lettering beside fine circular grooves.",
      },
    ],
  },
  title: "Playlist Shopper — Spotify & rekordbox Track Matcher for DJs",
  description:
    "Compare Spotify playlists with your rekordbox XML library, find tracks not in your library export, and search Beatport and Bandcamp. Matching runs locally in your browser.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <LanguageProvider>{children}</LanguageProvider>
        <PageAnalytics />
      </body>
    </html>
  );
}
