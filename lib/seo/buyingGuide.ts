import type { Metadata } from "next";

export const guidePaths = {
  en: "/guides/buy-tracks-from-spotify-playlist",
  ja: "/ja/guides/buy-tracks-from-spotify-playlist",
} as const;

export type GuideLanguage = keyof typeof guidePaths;
type GuideCopy = {
  title: string;
  description: string;
  heading: string;
  introduction: string;
  definition: string;
  checkPlaylist: string;
  openApp: string;
  switchLanguage: string;
  navLabel: string;
  stepsHeading: string;
  steps: readonly {
    title: string;
    body: string;
    help?: { href: string; label: string };
  }[];
  libraryHeading: string;
  states: readonly (readonly [string, string])[];
  libraryCaution: string;
  questionsHeading: string;
  questions: readonly (readonly [string, string])[];
};

export const guideCopy: Record<GuideLanguage, GuideCopy> = {
  en: {
    title: "How to Buy Tracks from a Spotify Playlist for DJing",
    description:
      "Turn a Spotify playlist into a purchase shortlist. Check tracks against your rekordbox XML, review different mixes, and find tracks on Beatport or Bandcamp.",
    heading: "How to buy tracks from a Spotify playlist for DJing",
    introduction:
      "A Spotify playlist is a useful starting point for digging, but it is not a collection of purchased audio files. Before buying tracks, compare the playlist with your existing rekordbox library and check the correct versions on Beatport or Bandcamp.",
    definition:
      "Playlist Shopper is a browser-based tool for building that shortlist, not a playlist converter or audio downloader.",
    checkPlaylist: "Check your Spotify playlist",
    openApp: "Open Playlist Shopper",
    switchLanguage: "日本語",
    navLabel: "Guide navigation",
    stepsHeading: "Build a purchase shortlist in three steps",
    steps: [
      {
        title: "Copy the Spotify playlist link",
        body: "In Spotify, share a public playlist and copy its link. Open Playlist Shopper and paste the link. Some public playlists have access restrictions, so not every playlist can be read. No Spotify login is needed for supported public playlists.",
      },
      {
        title: "Compare it with your rekordbox library",
        body: "In rekordbox on your computer, open the File menu and select “Export Collection in xml format.” Save the XML and select it in Playlist Shopper. The export is optional, and the file and matching stay in your browser.",
        help: {
          href: "https://rekordbox.com/en/support/faq/operation-hints-7/",
          label: "Official rekordbox export help",
        },
      },
      {
        title: "Review the tracks and find the right mixes",
        body: "Filter to tracks not found in your XML, review uncertain matches, and open the Beatport or Bandcamp search links. Verify the artist, mix or remix, and release before buying. You can save candidates to Buy Later and return to them.",
      },
    ],
    libraryHeading: "What the library check tells you",
    states: [
      ["Matches XML", "A matching track appears in your exported collection."],
      [
        "Not in XML",
        "No match was found in the selected export. Check other libraries and purchases before buying.",
      ],
      [
        "Needs review",
        "Check whether the recording or mix is the same before making a purchase decision.",
      ],
      [
        "Not checked",
        "No library comparison has been performed for this track.",
      ],
    ],
    libraryCaution:
      "XML absence does not mean you do not own the track. An outdated export or a track purchased outside the exported collection may produce an unmatched result. Different versions may need review.",
    questionsHeading: "Frequently asked questions",
    questions: [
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
    ],
  },
  ja: {
    title: "SpotifyのプレイリストからDJ用の曲を購入する方法",
    description:
      "Spotifyで見つけた曲をDJ用に購入する手順。rekordboxのライブラリと照合し、重複購入を避けながらBeatportやBandcampで購入候補を探せます。",
    heading: "SpotifyのプレイリストからDJ用の曲を購入する方法",
    introduction:
      "Spotifyでディギングした曲をDJ用に購入するとき、一曲ずつストアで検索し、すでに持っている曲か確認するのは大変です。まずrekordboxのライブラリとプレイリストを照合して、購入候補を絞りましょう。Spotifyのプレイリスト自体は購入済みの音源ファイルではありません。",
    definition:
      "Playlist Shopperは、Spotifyのプレイリストをrekordboxのコレクションと照合し、BeatportやBandcampで購入候補を探すためのブラウザツールです。プレイリストの転送や音源のダウンロードを行うサービスではありません。",
    checkPlaylist: "Spotifyプレイリストをチェックする",
    openApp: "Playlist Shopperを開く",
    switchLanguage: "English",
    navLabel: "ガイドのナビゲーション",
    stepsHeading: "購入候補を絞り込む3ステップ",
    steps: [
      {
        title: "SpotifyのプレイリストURLをコピー",
        body: "Spotifyで公開プレイリストの共有リンクをコピーし、Playlist Shopperに貼り付けます。対応する公開プレイリストはSpotifyへのログインなしで確認できます。ただし、一部の公開プレイリストにはアクセス制限があります。",
      },
      {
        title: "rekordboxのコレクションと照合",
        body: "PCのrekordboxで「ファイル」メニューからコレクションをXML形式でエクスポートし、Playlist Shopperでそのファイルを選びます。XMLは必須ではありませんが、ライブラリに登録済みの曲を確認するときに使います。XMLの読み取りと照合はブラウザ内で完結します。",
        help: {
          href: "https://rekordbox.com/ja/support/faq/operation-hints-7/",
          label: "rekordbox公式ヘルプ",
        },
      },
      {
        title: "まだXMLにない曲を確認して購入候補へ",
        body: "XMLにない曲に絞り込み、不確かな照合結果は確認してから、BeatportやBandcampの検索リンクを開きます。オリジナルミックス、リミックス、Extended Mixなどの違いに注意して、正しいリリースを選びましょう。気になる曲は「あとで買う」に保存できます。",
      },
    ],
    libraryHeading: "ライブラリ照合結果の見方",
    states: [
      ["XMLと一致", "書き出したコレクション内に一致する曲が見つかっています。"],
      [
        "XMLになし",
        "選んだXMLに一致する曲が見つかっていません。他のライブラリや購入履歴も確認しましょう。",
      ],
      [
        "確認が必要",
        "同じ録音やミックスか確定できないため、購入前に確認が必要です。",
      ],
      ["未チェック", "まだライブラリとの照合を行っていません。"],
    ],
    libraryCaution:
      "XMLにないことは、曲を持っていないことの証明ではありません。古いXMLや別の場所に保存した音源などが、照合結果に反映されない場合があります。別バージョンの曲にも注意してください。",
    questionsHeading: "よくある質問",
    questions: [
      [
        "Spotifyの曲をそのままBeatportに移行・ダウンロードできますか？",
        "いいえ。Playlist Shopperは購入候補の整理を支援するツールです。Spotifyの音源ダウンロード、ストアへのプレイリスト転送、自動購入は行いません。",
      ],
      [
        "rekordboxのXMLは必須ですか？",
        "ライブラリとの照合にのみ必要です。XMLがなくても、対応する公開Spotifyプレイリストの曲一覧やストア検索リンクを利用できます。",
      ],
      [
        "rekordboxのXMLはサーバーに送信されますか？",
        "いいえ。XMLの読み取りと照合はブラウザ内で実行されます。XMLファイルとライブラリのメタデータはサーバーへ送信されません。",
      ],
      [
        "BeatportやBandcampで正しい曲が必ず見つかりますか？",
        "いいえ。リンクは購入先を探すための検索リンクです。楽曲の販売状況、価格、リリース、ミックスやバージョンは各ストアで確認してください。",
      ],
    ],
  },
};

export function buyingGuideMetadata(language: GuideLanguage): Metadata {
  const copy = guideCopy[language];
  const path = guidePaths[language];
  const locale = language === "ja" ? "ja_JP" : "en_US";
  return {
    title: copy.title + " | Playlist Shopper",
    description: copy.description,
    alternates: {
      canonical: path,
      languages: {
        en: guidePaths.en,
        ja: guidePaths.ja,
        "x-default": guidePaths.en,
      },
    },
    openGraph: {
      type: "article",
      url: path,
      title: copy.title,
      description: copy.description,
      siteName: "Playlist Shopper",
      locale,
      alternateLocale: [language === "ja" ? "en_US" : "ja_JP"],
      images: ["/og/playlist-shopper-v2.jpg"],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description: copy.description,
      images: ["/og/playlist-shopper-v2.jpg"],
    },
  };
}
