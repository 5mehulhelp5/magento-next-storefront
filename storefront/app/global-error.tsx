"use client";

import "./styles/tokens.css";

import { STATUS_HEADING, STATUS_MAIN, STATUS_SECTION } from "@/components/shell/status-frame";
import { isUnavailableError } from "@/components/shell/unavailable-digest";

// The root error boundary: shown only when the root layout itself fails, in place of it. Next.js
// puts this file's chunk into every page's HTML as an async script, so whatever it imports every
// route loads. With the translator (the whole message catalogue), `ErrorView`, `UnavailableView`
// and `Link` it was a 13.2 KB chunk on every page (#375; audit F1, docs/research/16-project-audit.md).
// So besides the stylesheet it imports only `status-frame.ts` and `unavailable-digest.ts`, which
// import nothing, and repeats:
// - the English strings of `messages/en.ts` (`error.*`, `unavailable.*`): the layout that reads the
//   store's locale has failed, so English is the only language known here anyway;
// - the classes `buttonVariants()` gives the secondary and ghost buttons, resolved: importing it
//   would bring `cva` and `clsx` into this chunk (the one exception to spec 07 section 4's
//   "no other module defines button classes");
// - a plain `<a href="/">` in place of the `Link` wrapper: a full load is what a page whose root
//   layout failed needs.
// tests/unit/global-error.test.tsx checks each copy against its source and the imports against
// this list, so they cannot drift.

const TEXT = {
  error: {
    label: "ERR",
    title: "Something went wrong",
    body: "This page could not be shown. Please try again.",
    retry: "Try again",
    home: "Go to the home page",
  },
  unavailable: {
    title: "The shop is temporarily unavailable",
    body: "Please try again in a minute.",
  },
};

// primitive-exception: this chunk loads on every route and imports only import-free modules, so it
// repeats buttonVariants()' resolved classes (#375; tests/unit/global-error.test.tsx keeps them equal).
const BUTTON =
  "group/button inline-flex max-w-full shrink-0 items-center justify-center rounded-md border wrap-label transition-[color,background-color,border-color] outline-none focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0";
const SIZE = "min-h-9 gap-2 py-1.5 text-sm [&_svg:not([class*='size-'])]:size-4";
const SECONDARY =
  "font-medium text-center border-transparent bg-secondary text-secondary-foreground not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground";
const GHOST =
  "font-medium text-center border-transparent text-foreground not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground";
const PAD = "px-3.5";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const unavailable = isUnavailableError(error);
  return (
    <html lang="en">
      <body>
        <title>{unavailable ? TEXT.unavailable.title : TEXT.error.title}</title>
        {unavailable ? (
          <main data-template="unavailable">
            <h1>{TEXT.unavailable.title}</h1>
            <p>{TEXT.unavailable.body}</p>
            <button type="button" onClick={() => retry()}>
              {TEXT.error.retry}
            </button>
          </main>
        ) : (
          <main data-template="error" className={STATUS_MAIN}>
            <section className={STATUS_SECTION}>
              <p
                aria-hidden="true"
                data-slot="status-label"
                className="figure text-sm text-muted-foreground"
              >
                {TEXT.error.label}
              </p>
              <h1 className={STATUS_HEADING}>{TEXT.error.title}</h1>
              <p className="text-base">{TEXT.error.body}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  // primitive-exception: buttonVariants() is not imported here (see BUTTON above)
                  type="button"
                  className={`${BUTTON} ${SECONDARY} ${SIZE} ${PAD}`}
                  onClick={() => retry()}
                >
                  {TEXT.error.retry}
                </button>
                {/* oxlint-disable-next-line nextjs/no-html-link-for-pages -- the root layout failed: a full load of home, and no Link wrapper in this chunk (#375) */}
                <a href="/" className={`${BUTTON} ${GHOST} ${SIZE} ${PAD}`}>
                  {TEXT.error.home}
                </a>
              </div>
            </section>
          </main>
        )}
      </body>
    </html>
  );
}
