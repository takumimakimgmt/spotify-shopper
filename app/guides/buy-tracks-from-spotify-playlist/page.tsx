import type { Metadata } from "next";
import Link from "next/link";

const path = "/guides/buy-tracks-from-spotify-playlist";
const title = "How to Buy Tracks from a Spotify Playlist for DJing";
const description =
  "Turn a Spotify playlist into a purchase shortlist. Check tracks against your rekordbox XML, review different mixes, and find tracks on Beatport or Bandcamp.";

export const metadata: Metadata = {
  title: `${title} | Playlist Shopper`,
  description,
  alternates: { canonical: path },
  openGraph: {
    type: "article",
    url: path,
    title,
    description,
    siteName: "Playlist Shopper",
    locale: "en_US",
    images: ["/og/playlist-shopper-v2.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og/playlist-shopper-v2.jpg"],
  },
};

const states = [
  ["Matches XML", "A matching track appears in your exported collection."],
  [
    "Not in XML",
    "No match was found in the selected export. Check other libraries and purchases before buying.",
  ],
  [
    "Needs review",
    "Check whether the recording or mix is the same before making a purchase decision.",
  ],
  ["Not checked", "No library comparison has been performed for this track."],
];

const questions = [
  [
    "Does Playlist Shopper transfer or download Spotify tracks?",
    "No. It helps you prepare a track purchase shortlist. It does not download Spotify audio, transfer playlists to a store, or purchase tracks automatically.",
  ],
  [
    "Do I need a rekordbox XML file?",
    "Only for checking your library. You can browse supported public Spotify playlists and use store search links without XML.",
  ],
  [
    "Is my XML uploaded?",
    "No. Playlist Shopper reads and compares your rekordbox XML in your browser. The XML and its library metadata are not uploaded to the server.",
  ],
  [
    "Are the Beatport and Bandcamp links verified product matches?",
    "No. The links help you search for tracks. Check the actual release, version, availability, and price at the store.",
  ],
];

export default function BuyTracksFromSpotifyGuide() {
  return (
    <main lang="en" className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <nav aria-label="Breadcrumb" className="mb-10">
        <Link href="/" className="ps-link">
          Playlist Shopper
        </Link>
      </nav>
      <article className="space-y-10">
        <header className="space-y-5 border-b border-white/15 pb-8">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
            How to buy tracks from a Spotify playlist for DJing
          </h1>
          <p className="text-lg leading-8 text-secondary">
            A Spotify playlist is a useful starting point for digging, but it is
            not a collection of purchased audio files. Before buying tracks,
            compare the playlist with your existing rekordbox library and check
            the correct versions on Beatport or Bandcamp.
          </p>
          <p className="leading-7 text-secondary">
            Playlist Shopper is a browser-based tool for building that
            shortlist, not a playlist converter or audio downloader.
          </p>
          <Link href="/" className="ps-action-primary">
            Check your Spotify playlist
          </Link>
        </header>
        <section className="space-y-4" aria-labelledby="steps">
          <h2 id="steps" className="text-2xl font-semibold tracking-tight">
            Build a purchase shortlist in three steps
          </h2>
          <ol className="list-decimal space-y-6 pl-5 leading-7 text-secondary">
            <li>
              <h3 className="font-semibold text-foreground">
                Copy the Spotify playlist link
              </h3>
              <p>
                In Spotify, share a public playlist and copy its link. Open
                Playlist Shopper and paste the link. Some public playlists have
                access restrictions, so not every playlist can be read. No
                Spotify login is needed for supported public playlists.
              </p>
            </li>
            <li>
              <h3 className="font-semibold text-foreground">
                Compare it with your rekordbox library
              </h3>
              <p>
                In rekordbox on your computer, open the File menu and select
                “Export Collection in xml format.” Save the XML and select it in
                Playlist Shopper. The export is optional, and the file and
                matching stay in your browser.
              </p>
              <p className="mt-2">
                <a
                  href="https://rekordbox.com/en/support/faq/operation-hints-7/"
                  className="ps-link"
                >
                  Official rekordbox export help
                </a>
              </p>
            </li>
            <li>
              <h3 className="font-semibold text-foreground">
                Review the tracks and find the right mixes
              </h3>
              <p>
                Filter to tracks not found in your XML, review uncertain
                matches, and open the Beatport or Bandcamp search links. Verify
                the artist, mix or remix, and release before buying. You can
                save candidates to Buy Later and return to them.
              </p>
            </li>
          </ol>
        </section>
        <section className="space-y-4" aria-labelledby="library-check">
          <h2
            id="library-check"
            className="text-2xl font-semibold tracking-tight"
          >
            What the library check tells you
          </h2>
          <dl className="ps-card divide-y divide-white/10 px-5">
            {states.map(([label, explanation]) => (
              <div key={label} className="space-y-1 py-4">
                <dt className="font-semibold">{label}</dt>
                <dd className="text-sm leading-6 text-secondary">
                  {explanation}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-sm leading-6 text-muted">
            XML absence does not mean you do not own the track. An outdated
            export or a track purchased outside the exported collection may
            produce an unmatched result. Different versions may need review.
          </p>
        </section>
        <section className="space-y-4" aria-labelledby="questions">
          <h2 id="questions" className="text-2xl font-semibold tracking-tight">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-white/15 border-y border-white/15">
            {questions.map(([question, answer]) => (
              <div key={question} className="space-y-2 py-5">
                <h3 className="font-semibold">{question}</h3>
                <p className="leading-7 text-secondary">{answer}</p>
              </div>
            ))}
          </div>
        </section>
        <footer className="pb-4">
          <Link href="/" className="ps-action-primary">
            Open Playlist Shopper
          </Link>
        </footer>
      </article>
    </main>
  );
}
