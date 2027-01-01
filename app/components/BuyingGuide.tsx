import Link from "next/link";
import {
  guideCopy,
  guidePaths,
  type GuideLanguage,
} from "@/lib/seo/buyingGuide";

export default function BuyingGuide({ language }: { language: GuideLanguage }) {
  const copy = guideCopy[language];
  const otherLanguage = language === "en" ? "ja" : "en";

  return (
    <main
      lang={language}
      className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16"
    >
      <nav
        aria-label={copy.navLabel}
        className="mb-10 flex items-center justify-between gap-4"
      >
        <Link href="/" className="ps-link">
          Playlist Shopper
        </Link>
        <Link
          href={guidePaths[otherLanguage]}
          hrefLang={otherLanguage}
          lang={otherLanguage}
          className="ps-link"
        >
          {copy.switchLanguage}
        </Link>
      </nav>
      <article className="space-y-10">
        <header className="space-y-5 border-b border-white/15 pb-8">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
            {copy.heading}
          </h1>
          <p className="text-lg leading-8 text-secondary">
            {copy.introduction}
          </p>
          <p className="leading-7 text-secondary">{copy.definition}</p>
          <Link href="/" className="ps-action-primary">
            {copy.checkPlaylist}
          </Link>
        </header>
        <section className="space-y-4" aria-labelledby="steps">
          <h2 id="steps" className="text-2xl font-semibold tracking-tight">
            {copy.stepsHeading}
          </h2>
          <ol className="list-decimal space-y-6 pl-5 leading-7 text-secondary">
            {copy.steps.map(({ title, body, help }) => (
              <li key={title}>
                <h3 className="font-semibold text-foreground">{title}</h3>
                <p>{body}</p>
                {help && (
                  <p className="mt-2">
                    <a href={help.href} className="ps-link">
                      {help.label}
                    </a>
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
        <section className="space-y-4" aria-labelledby="library-check">
          <h2
            id="library-check"
            className="text-2xl font-semibold tracking-tight"
          >
            {copy.libraryHeading}
          </h2>
          <dl className="ps-card divide-y divide-white/10 px-5">
            {copy.states.map(([label, explanation]) => (
              <div key={label} className="space-y-1 py-4">
                <dt className="font-semibold">{label}</dt>
                <dd className="text-sm leading-6 text-secondary">
                  {explanation}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-sm leading-6 text-muted">{copy.libraryCaution}</p>
        </section>
        <section className="space-y-4" aria-labelledby="questions">
          <h2 id="questions" className="text-2xl font-semibold tracking-tight">
            {copy.questionsHeading}
          </h2>
          <div className="divide-y divide-white/15 border-y border-white/15">
            {copy.questions.map(([question, answer]) => (
              <div key={question} className="space-y-2 py-5">
                <h3 className="font-semibold">{question}</h3>
                <p className="leading-7 text-secondary">{answer}</p>
              </div>
            ))}
          </div>
        </section>
        <footer className="pb-4">
          <Link href="/" className="ps-action-primary">
            {copy.openApp}
          </Link>
        </footer>
      </article>
    </main>
  );
}
