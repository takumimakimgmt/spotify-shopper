import type { Metadata } from "next";
import Link from "next/link";
import { beatportTrackingEnabled } from "@/lib/affiliates/beatport";

export const metadata: Metadata = {
  title: "Privacy | Playlist Shopper",
  description:
    "How Playlist Shopper handles playlists, local files and store links.",
  alternates: { canonical: "/privacy" },
  openGraph: { title: "Privacy | Playlist Shopper", url: "/privacy" },
};

const tracking = beatportTrackingEnabled();
const sections = {
  ja: [
    [
      "プレイリストの取得",
      "Playlist Shopperはこの方針に従って情報を扱います。入力したSpotifyのURLやIDをVercel上で処理し、Spotifyから曲名、アーティスト、アルバム、識別子などを取得して比較と購入候補の整理に使います。公開プレイリストの取得結果は、Vercelのサーバーのメモリ内で取得後60秒間、再利用する場合があります。",
    ],
    [
      "端末に保存する情報",
      "rekordbox XMLの解析と照合はブラウザ内で行い、XMLファイルはサーバーに送信しません。履歴、進捗、保存したライブラリ、判定、購入候補、言語設定はブラウザに残ることがあります。「チェック履歴を消す」ではライブラリや購入候補は残ります。すべて消すにはブラウザでこのサイトのデータを削除してください。書き出したCSVは別途削除してください。",
    ],
    [
      "Spotify連携とCookie",
      "連携を利用する場合、許可された非公開・共同プレイリストの読み取りに暗号化した認証Cookieを使います。認証手続きは最長10分、接続は最長1時間です。連携解除で認証Cookieを消去します。端末内の保存データは別途削除してください。ブラウザでCookieを拒否・削除できますが、連携が使えなくなる場合があります。",
    ],
    [
      "アクセス解析と運用",
      "利用状況の把握にVercel Web Analyticsを使い、ページ、参照元、端末の種類などを集計します。改善のため、画面表示、読み込みの開始・成功・失敗、XML照合、購入候補への追加、ストアリンクのクリックを操作ごとにページ読み込み当たり1回まで自サイトの短期ログに記録します。取得結果の区分と所要時間帯も記録します。日次集計を有効にした場合は、操作・取得の種類別件数だけをUpstashに最長30日間保存します。操作の集計には曲情報・URL・ファイル名・ユーザーIDを含めません。ブラウザのDo Not TrackまたはGlobal Privacy Controlが有効な場合、この操作記録を停止します。アクセス解析用の第三者Cookieは使用しません。障害対応や不正利用防止のため、配信事業者がIPアドレスやリクエスト情報を各社の保存方針に従って処理する場合があります。",
    ],
    [
      "外部ストア",
      "検索リンクを開くと、曲名・アーティスト名やISRCなどがBeatportまたはBandcampに渡ります。外部サイトでは各社の方針に基づきCookieが使われる場合があります。" +
        (tracking
          ? "BeatportリンクはPost Affiliate Proを経由し、検索先URLと紹介IDを使って成果を計測します。購入により運営者が報酬を受け取る場合があります。"
          : "このバージョンではBeatport紹介報酬の計測は無効です。"),
    ],
  ],
  en: [
    [
      "Playlist requests",
      "Playlist Shopper handles data under this policy. We process Spotify URLs or IDs on Vercel to retrieve track titles, artists, albums and identifiers from Spotify for matching and shopping lists. We may reuse public playlist results from an in-memory cache on Vercel for up to 60 seconds after retrieval.",
    ],
    [
      "Your device",
      "Your browser parses and matches rekordbox XML without uploading the file. History, progress, saved libraries, decisions, Buy Later and language preferences may persist in this browser. Clear analysis history keeps your library and Buy Later. Clear site data in your browser to remove all local records. Delete exported CSV files separately.",
    ],
    [
      "Spotify connection and cookies",
      "If you connect Spotify, we use encrypted cookies to read authorized private and collaborative playlists. Sign-in cookies last up to ten minutes and sessions up to one hour. Disconnect clears authentication cookies. Remove saved local data separately. You can block or delete cookies in your browser, which may prevent sign-in.",
    ],
    [
      "Analytics and operations",
      "We use Vercel Web Analytics to measure visits, referrals and device types without third-party analytics cookies. For product improvements, short-lived site logs record workspace views, load attempts, successes and errors, XML matching, saves and store clicks once per action type per page load. We also record request outcome categories and duration ranges. When daily reporting is enabled, only aggregate counts by action, outcome and duration range are stored in Upstash for up to 30 days. These action reports exclude track details, URLs, filenames and user IDs and are disabled for Do Not Track or Global Privacy Control. Hosting providers may process IP addresses and request logs for troubleshooting and abuse prevention under their own retention policies.",
    ],
    [
      "External stores",
      "Opening a search link sends details such as title and artist or ISRC to Beatport or Bandcamp. External sites may set cookies under their own policies. " +
        (tracking
          ? "Beatport links go through Post Affiliate Pro with the destination URL and referral ID. We may earn commissions on purchases."
          : "Beatport affiliate tracking is off in this build."),
    ],
  ],
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-10 px-6 py-12 text-sm leading-7">
      <nav className="flex flex-wrap gap-5">
        <Link className="ps-link" href="/">
          Playlist Shopper
        </Link>
        <a className="ps-link" href="#ja">
          日本語
        </a>
        <a className="ps-link" href="#en">
          English
        </a>
      </nav>
      <h1 className="text-2xl font-semibold">Privacy / プライバシーポリシー</h1>
      {(["ja", "en"] as const).map((lang) => (
        <section
          key={lang}
          lang={lang}
          id={lang}
          className="space-y-6 scroll-mt-8"
        >
          {sections[lang].map(([heading, body]) => (
            <div key={heading}>
              <h2 className="text-base font-semibold">{heading}</h2>
              <p className="text-secondary">{body}</p>
            </div>
          ))}
          <p>
            {lang === "ja"
              ? "個人情報の照会・削除のご相談"
              : "Data access and deletion inquiries"}{" "}
            · Takumi Maki
            <br />
            <a
              className="ps-link"
              href="https://www.instagram.com/takumimakis_works/"
            >
              Instagram @takumimakis_works
            </a>
          </p>
        </section>
      ))}
    </main>
  );
}
